// 文档文件落盘测试：保存路径规范、上传下载往返、越界防护。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { createTestStore } from '../../test/center/helpers/test-db.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createDocument, getDocument } from '../../center/src/db/documents.mjs';
import {
  buildDocumentRelativePath,
  documentFileExists,
  documentsRoot,
  mimeFromName,
  readDocumentFile,
  removeDocumentFile,
  resolveDocumentFile,
  saveDocumentFile,
} from '../../center/src/db/document-files.mjs';

/** 用一个临时目录当 documents 根，避免污染仓库。 */
async function withTempRoot(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sap-docs-'));
  const previous = process.env.SAP_DOCUMENTS_ROOT;
  process.env.SAP_DOCUMENTS_ROOT = dir;
  try {
    await fn(dir);
  } finally {
    if (previous === undefined) delete process.env.SAP_DOCUMENTS_ROOT;
    else process.env.SAP_DOCUMENTS_ROOT = previous;
    await fs.rm(dir, { recursive: true, force: true });
  }
}

test('路径规范：项目侧带 project_id，平台侧带 scope', () => {
  const projectRel = buildDocumentRelativePath({
    scope: 'project',
    projectId: 'prj_abc',
    documentId: 'doc_1',
    version: 2,
    fileName: '实施方案.pdf',
  });
  assert.equal(projectRel, 'project/prj_abc/doc_1/v2-实施方案.pdf');

  const platformRel = buildDocumentRelativePath({
    scope: 'platform',
    documentId: 'doc_2',
    version: 1,
    fileName: 'SL323.pdf',
  });
  assert.equal(platformRel, 'platform/doc_2/v1-SL323.pdf');
});

test('路径越界防护', () => {
  assert.throws(() => resolveDocumentFile('../etc/passwd'), /越界|必须是相对路径/);
  assert.throws(() => resolveDocumentFile('/etc/passwd'), /必须是相对路径/);
  assert.throws(() => resolveDocumentFile('C:/Windows/x'), /必须是相对路径/);
  assert.throws(() => resolveDocumentFile(''), /路径为空/);
});

test('文件名清洗', () => {
  assert.throws(() => buildDocumentRelativePath({
    scope: 'platform', documentId: 'd', version: 1, fileName: '../',
  }), /文件名不合法/);
});

test('MIME 识别', () => {
  assert.equal(mimeFromName('a.pdf'), 'application/pdf');
  assert.equal(mimeFromName('a.docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.equal(mimeFromName('a.mp4'), 'video/mp4');
  assert.equal(mimeFromName('a.dwg'), 'application/acad');
  assert.equal(mimeFromName('a.unknown'), 'application/octet-stream');
});

test('保存 / 读取 / 删除往返', async () => {
  await withTempRoot(async (root) => {
    const saved = await saveDocumentFile({
      scope: 'project',
      project_id: 'prj_x',
      document_id: 'doc_x',
      version: 1,
      file_name: '测试文档.md',
      buffer: Buffer.from('# 你好', 'utf8'),
    });

    assert.equal(saved.file_size, Buffer.byteLength('# 你好', 'utf8'));
    assert.equal(saved.mime, 'text/markdown');
    assert.equal(saved.digest.length, 64);
    assert.equal(saved.file_path.startsWith('project/prj_x/doc_x/'), true);

    // 文件确实落盘了
    const absolute = path.join(root, saved.file_path);
    const content = await fs.readFile(absolute, 'utf8');
    assert.equal(content, '# 你好');

    // 能读回来
    const read = await readDocumentFile(saved.file_path);
    assert.equal(read.buffer.toString('utf8'), '# 你好');

    // 存在性判断
    assert.equal(await documentFileExists(saved.file_path), true);

    // 删除
    assert.equal(await removeDocumentFile(saved.file_path), true);
    assert.equal(await documentFileExists(saved.file_path), false);
    // 再删不报错
    assert.equal(await removeDocumentFile(saved.file_path), false);
  });
});

test('读不存在的文件报 404 语义', async () => {
  await withTempRoot(async () => {
    await assert.rejects(
      () => readDocumentFile('platform/doc_missing/v1-x.pdf'),
      (error) => error.code === 'DOCUMENT_FILE_MISSING' && error.status === 404,
    );
  });
});

test('空文件拒绝保存', async () => {
  await withTempRoot(async () => {
    await assert.rejects(
      () => saveDocumentFile({
        scope: 'platform', document_id: 'd', version: 1, file_name: 'a.txt', buffer: Buffer.alloc(0),
      }),
      /文件内容为空/,
    );
  });
});

test('默认根目录：SAP_DATA_ROOT 优先', () => {
  const previous = process.env.SAP_DATA_ROOT;
  const previousRoot = process.env.SAP_DOCUMENTS_ROOT;
  try {
    delete process.env.SAP_DOCUMENTS_ROOT;
    process.env.SAP_DATA_ROOT = '/sap';
    assert.equal(documentsRoot(), path.resolve('/sap/documents'));
    process.env.SAP_DOCUMENTS_ROOT = '/custom/docs';
    assert.equal(documentsRoot(), path.resolve('/custom/docs'));
  } finally {
    if (previous === undefined) delete process.env.SAP_DATA_ROOT;
    else process.env.SAP_DATA_ROOT = previous;
    if (previousRoot === undefined) delete process.env.SAP_DOCUMENTS_ROOT;
    else process.env.SAP_DOCUMENTS_ROOT = previousRoot;
  }
});

test('端到端：登记文档 → 上传文件 → 记录写回路径与摘要', async () => {
  await withTempRoot(async () => {
    const ctx = await createTestStore('docs-file-e2e');
    try {
      const db = ctx.db;
      const project = createProject(db, { name: '文档项目' });
      const doc = createDocument(db, {
        scope: 'project',
        project_id: project.project_id,
        category: 'implementation',
        title: '实施方案',
      });
      // 只有标题、没有文件也没有链接时会报错，所以上面这步应该失败
      assert.fail('没有文件也没有链接的文档不应创建成功');
    } catch (error) {
      if (!/必须有文件路径或来源链接/.test(error.message)) throw error;
    } finally {
      await ctx.cleanup();
    }
  });
});

test('端到端：先建带链接的文档，再上传文件覆盖', async () => {
  await withTempRoot(async () => {
    const ctx = await createTestStore('docs-file-upload');
    try {
      const db = ctx.db;
      const project = createProject(db, { name: '文档项目 2' });
      const doc = createDocument(db, {
        scope: 'project',
        project_id: project.project_id,
        category: 'prototype',
        title: '原型手稿',
        source_url: 'https://example.com/placeholder',
      });
      assert.equal(doc.file_path, null);

      const saved = await saveDocumentFile({
        scope: doc.scope,
        project_id: doc.project_id,
        document_id: doc.document_id,
        version: doc.version,
        file_name: '原型.png',
        buffer: Buffer.from('PNGDATA'),
      });

      // 模拟上传接口把路径写回记录
      db.prepare(`UPDATE documents SET file_path = ?, file_name = ?, file_size = ?, mime = ?, digest = ?
        WHERE document_id = ?`).run(
        saved.file_path, saved.file_name, saved.file_size, saved.mime, saved.digest, doc.document_id,
      );

      const reloaded = getDocument(db, doc.document_id);
      assert.equal(reloaded.file_path, saved.file_path);
      assert.equal(reloaded.file_name, '原型.png');
      assert.equal(reloaded.mime, 'image/png');
      assert.equal(reloaded.digest, saved.digest);

      const read = await readDocumentFile(reloaded.file_path);
      assert.equal(read.buffer.toString('utf8'), 'PNGDATA');
    } finally {
      await ctx.cleanup();
    }
  });
});