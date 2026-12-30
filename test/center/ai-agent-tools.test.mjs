// AI 助手「干活」能力测试：附件提取（docx/txt）、操作手册草稿、需求草稿、人工采纳。
// 运行：node --test test/center/ai-agent-tools.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { openStoreAsync, createProject, createRequirement, listAiSuggestions } from '../../center/src/store.mjs';
import { createArtifact, getArtifact, listArtifacts } from '../../center/src/db/artifacts.mjs';
import { extractFileText, extractFiles, docxXmlToText } from '../../center/src/ai/file-extract.mjs';
import {
  adoptAgentDraft,
  findManuals,
  listAgentDrafts,
  runAgentTool,
} from '../../center/src/ai/agent-tools.mjs';
import { createToolRuntime } from '../../center/src/ai/tool-registry.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-agent-tools-test-${process.pid}-${Date.now()}.db`);
let db;
let projectId;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  const project = createProject(db, { name: 'AI 助手干活项目' });
  projectId = project.project_id;
});

test.after(async () => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

// ------------------------------------------------------------ 测试用 docx 构造

function crc32(buffer) {
  return zlib.crc32(buffer) >>> 0;
}

function zipStored(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const data = Buffer.from(file.data, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);

    offset += local.length + name.length + data.length;
  }
  const centralBuffer = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralBuffer, eocd]);
}

function makeDocx(paragraphs) {
  const body = paragraphs.map((text) => `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`).join('');
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;
  return zipStored([
    { name: '[Content_Types].xml', data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
    { name: 'word/document.xml', data: documentXml },
  ]);
}

// ------------------------------------------------------------ 附件提取

test('附件提取：docx 段落、表格与转义字符都能取成文本', async () => {
  const buffer = makeDocx([
    '业主会议纪要 2026-12-20',
    '1. 首页要能导出 Excel，且按当前筛选条件导出。',
    '2. 登录后 30 分钟无操作自动退出。',
    '3. 报表页增加「按流域汇总」视图 &amp; 导出。',
  ]);
  const text = extractFileText({ name: '会议纪要.docx', content_base64: buffer.toString('base64') }).text;
  assert.match(text, /业主会议纪要 2026-12-20/);
  assert.match(text, /按当前筛选条件导出/);
  assert.match(text, /自动退出/);
  assert.match(text, /&/);
});

test('附件提取：表格单元格用制表符、段落换行', async () => {
  const xml = '<w:document><w:body><w:tbl><w:tr><w:tc><w:p><w:r><w:t>意见</w:t></w:r></w:p></w:tc>'
    + '<w:tc><w:p><w:r><w:t>负责人</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>';
  const text = docxXmlToText(xml);
  assert.match(text, /意见\t负责人/);
});

test('附件提取：txt / md 直接取文本，超长截断并标记', async () => {
  const short = extractFileText({ name: 'notes.txt', text: '业主说首页要加快捷入口' });
  assert.equal(short.text, '业主说首页要加快捷入口');
  assert.equal(short.truncated, false);

  const long = extractFileText({ name: 'big.md', text: 'x'.repeat(70000) });
  assert.equal(long.truncated, true);
  assert.ok(long.text.length < 70000);
});

test('附件提取：不支持的类型 / 空文件 / 坏 docx 都给人话错误', async () => {
  assert.throws(
    () => extractFileText({ name: 'a.pdf', text: 'x' }),
    (error) => error.code === 'FILE_TYPE_UNSUPPORTED' && /docx/.test(error.message),
  );
  assert.throws(
    () => extractFileText({ name: 'empty.txt' }),
    (error) => error.code === 'FILE_EMPTY',
  );
  assert.throws(
    () => extractFileText({ name: 'broken.docx', content_base64: Buffer.from('not a zip').toString('base64') }),
    (error) => error.code === 'FILE_PARSE_FAILED',
  );
  assert.throws(
    () => extractFiles([{ name: 'a.txt', text: 'a' }, { name: 'b.txt', text: 'b' }, { name: 'c.txt', text: 'c' },
      { name: 'd.txt', text: 'd' }, { name: 'e.txt', text: 'e' }, { name: 'f.txt', text: 'f' }]),
    (error) => error.code === 'FILE_TOO_MANY',
  );
});

// ------------------------------------------------------------ 操作手册草稿

test('操作手册：生成草稿 → 人确认后才成为文档制品', async () => {
  const result = await runAgentTool(db, projectId, 'manual_draft', {
    name: 'SuperAgentPlus 操作手册',
    summary: '第一版操作手册',
    sections: [
      { title: '快速开始', body: '登录后从项目列表进入项目。' },
      { title: '需求工作台', body: '在需求页提交与跟进需求。' },
    ],
    reason: '首次生成',
  }, 'test-model');
  assert.equal(result.action, 'manual');
  assert.equal(result.needs_confirmation, true);

  // 草稿阶段还没有制品
  assert.equal(findManuals(db, projectId).length, 0);

  const draftId = result.draft_id;
  const drafts = listAgentDrafts(db, projectId);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].draft_id, draftId);

  const adopted = adoptAgentDraft(db, projectId, draftId, 'act_tester');
  assert.equal(adopted.action, 'manual');
  assert.equal(adopted.version, 1);

  const artifact = getArtifact(db, adopted.artifact_id);
  assert.equal(artifact.type, 'document');
  assert.equal(artifact.status, 'draft');
  assert.match(artifact.content.markdown, /# SuperAgentPlus 操作手册/);
  assert.equal(artifact.content.sections.length, 2);
  assert.equal(artifact.content.generated_by, 'ai');

  const manuals = findManuals(db, projectId);
  assert.equal(manuals.length, 1);
  assert.equal(manuals[0].artifact_id, adopted.artifact_id);
});

test('操作手册：功能没变也原样给新版；有改动只替换受影响章节', async () => {
  const existing = findManuals(db, projectId)[0];
  const result = await runAgentTool(db, projectId, 'manual_draft', {
    name: 'SuperAgentPlus 操作手册',
    summary: '补充导出功能说明',
    sections: [
      // 只给改动的那一章：其余章节应由后端从旧版自动带过来
      { title: '导出', body: '首页可导出当前筛选结果。' },
    ],
    supersedes_artifact_id: existing.artifact_id,
    changed_sections: ['导出'],
    reason: '新增导出功能，其余章节未变',
  }, 'test-model');
  assert.match(result.summary, /在 v1 基础上更新，共 3 章（改动 1 处）/);
  const adopted = adoptAgentDraft(db, projectId, result.draft_id, 'act_tester');
  const updated = getArtifact(db, adopted.artifact_id);
  assert.equal(updated.version, 2);
  assert.equal(updated.status, 'draft');
  assert.equal(updated.supersedes, existing.artifact_id);
  assert.deepEqual(updated.content.changed_sections, ['导出']);
  assert.deepEqual(updated.content.sections.map((one) => one.title), ['快速开始', '需求工作台', '导出']);
  assert.equal(updated.content.sections[0].body, '登录后从项目列表进入项目。');
  assert.equal(updated.content.sections[2].body, '首页可导出当前筛选结果。');

  // 旧版本保留，不静默覆盖
  assert.equal(getArtifact(db, existing.artifact_id).status, 'draft');
});

test('操作手册：缺章节 / 更新不存在的手册 都拒绝', async () => {
  await assert.rejects(
    () => runAgentTool(db, projectId, 'manual_draft', { name: 'x', summary: 's', sections: [] }, 'test-model'),
    (error) => error.code === 'MANUAL_SECTIONS_REQUIRED',
  );
  await assert.rejects(
    () => runAgentTool(db, projectId, 'manual_draft', {
      name: 'x',
      summary: 's',
      sections: [{ title: 'a', body: 'b' }],
      supersedes_artifact_id: 'art_missing',
    }, 'test-model'),
    (error) => error.code === 'MANUAL_SUPERSEDES_INVALID',
  );
});

// ------------------------------------------------------------ 会议记录 → 需求草稿

test('会议记录：整理成需求草稿，确认后批量录入项目', async () => {
  const result = await runAgentTool(db, projectId, 'meeting_draft_requirements', {
    source_ref: '业主会议 2026-12-20',
    reason: '按会议纪要逐条整理',
    items: [
      { raw_text: '首页要能导出 Excel，且按当前筛选条件导出。', kind: 'improvement', claimed_level: 'L2' },
      { raw_text: '登录后 30 分钟无操作自动退出。', kind: 'issue', claimed_level: 'L1' },
    ],
  }, 'test-model');
  assert.equal(result.action, 'requirements');

  const drafts = listAgentDrafts(db, projectId);
  const draft = drafts.find((one) => one.draft_id === result.draft_id);
  assert.equal(draft.payload.data.items.length, 2);
  assert.equal(draft.payload.data.source_ref, '业主会议 2026-12-20');

  const adopted = adoptAgentDraft(db, projectId, result.draft_id, 'act_tester');
  assert.equal(adopted.created.length, 2);
  for (const one of adopted.created) {
    const row = db.prepare('SELECT * FROM requirements WHERE requirement_id = ?').get(one.requirement_id);
    assert.equal(row.project_id, projectId);
    assert.equal(row.status, 'submitted');
    assert.equal(row.author, 'act_tester');
    assert.equal(row.source_ref, '业主会议 2026-12-20');
  }
});

test('会议记录：空列表 / 超长原文 / 非本项目草稿都拒绝', async () => {
  await assert.rejects(
    () => runAgentTool(db, projectId, 'meeting_draft_requirements', { items: [] }, 'test-model'),
    (error) => error.code === 'REQUIREMENT_DRAFTS_EMPTY',
  );
  await assert.rejects(
    () => runAgentTool(db, projectId, 'meeting_draft_requirements', { items: [{ raw_text: '   ' }] }, 'test-model'),
    (error) => error.code === 'REQUIREMENT_DRAFT_INVALID',
  );
  assert.throws(
    () => adoptAgentDraft(db, 'prj_other', 'draft_missing', 'act_tester'),
    (error) => error.code === 'AGENT_DRAFT_NOT_FOUND',
  );
});

// ------------------------------------------------------------ 工具注册

test('工具注册：草稿工具可用，写类 MCP 工具不暴露', async () => {
  const runtime = await createToolRuntime({
    db,
    projectId,
    centerUrl: 'http://127.0.0.1:1',
    model: 'test-model',
  });
  const names = runtime.definitions.map((one) => one.function.name);
  assert.ok(names.includes('manual_find'));
  assert.ok(names.includes('manual_draft'));
  assert.ok(names.includes('meeting_draft_requirements'));
  assert.ok(names.includes('repo_list'));
  assert.ok(!names.includes('sap_create_requirement'));
  assert.ok(!names.includes('sap_review'));
  runtime.close();
});

test('工具注册：草稿工具写的是 agent_draft 建议，不直接建需求/制品', async () => {
  const before = db.prepare('SELECT COUNT(*) AS n FROM requirements WHERE project_id = ?').get(projectId).n;
  const beforeArtifacts = listArtifacts(db, { project_id: projectId, type: 'document' }).length;
  const runtime = await createToolRuntime({
    db,
    projectId,
    centerUrl: 'http://127.0.0.1:1',
    model: 'test-model',
  });
  try {
    const result = await runtime.execute('meeting_draft_requirements', {
      items: [{ raw_text: '工具调用产生的草稿不应该立刻建需求' }],
    });
    assert.equal(result.ok, true);
    const after = db.prepare('SELECT COUNT(*) AS n FROM requirements WHERE project_id = ?').get(projectId).n;
    assert.equal(after, before);
    assert.equal(listArtifacts(db, { project_id: projectId, type: 'document' }).length, beforeArtifacts);
    const saved = listAiSuggestions(db, { project_id: projectId, kind: 'agent_draft' })
      .find((one) => one.suggestion_id === result.data.draft_id);
    assert.ok(saved);
    assert.equal(saved.payload.action, 'requirements');
  } finally {
    runtime.close();
  }
});

// ------------------------------------------------------------ HTTP

test('HTTP：草稿可列出、可采纳；缺 project_id 返回 400', async () => {
  const draft = await runAgentTool(db, projectId, 'meeting_draft_requirements', {
    items: [{ raw_text: 'HTTP 采纳路径验证：导出要支持 CSV' }],
  }, 'test-model');

  const server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const listed = await fetch(`${base}/ai/agent/drafts?project_id=${projectId}`).then((res) => res.json());
    assert.ok(listed.drafts.some((one) => one.draft_id === draft.draft_id));

    const adopted = await fetch(`${base}/ai/agent/drafts/${draft.draft_id}/adopt`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ project_id: projectId }),
    });
    assert.equal(adopted.status, 201);
    const body = await adopted.json();
    assert.equal(body.action, 'requirements');
    assert.equal(body.created.length, 1);

    const missing = await fetch(`${base}/ai/agent/drafts/${draft.draft_id}/adopt`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(missing.status, 400);
    assert.equal((await missing.json()).code, 'PROJECT_REQUIRED');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
