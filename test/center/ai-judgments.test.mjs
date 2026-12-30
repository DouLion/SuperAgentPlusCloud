// AI 判断点拆分：草稿必须有原文出处，采纳才落判断点，重复采纳被拒。
// 用注入的假 fetch 隔离真实模型。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createRequirement } from '../../center/src/db/requirements.mjs';
import { listJudgments, judgmentSummary } from '../../center/src/db/judgments.mjs';
import { adoptJudgments, suggestJudgments } from '../../center/src/ai/judgments.mjs';
import { testSettings } from '../../test/center/setup-env.mjs';

const ENV_KEYS = ['SAP_LLM_BASE_URL', 'SAP_LLM_API_KEY', 'SAP_LLM_MODEL'];
const originalEnv = {};
const originalFetch = globalThis.fetch;
const dbPath = path.join(os.tmpdir(), `sap-ai-judgment-${process.pid}-${Date.now()}.db`);
const ISOLATED_CONFIG = path.join(os.tmpdir(), `sap-ai-judgment-config-${process.pid}.json`);

let db;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  for (const key of ENV_KEYS) originalEnv[key] = process.env[key];
  originalEnv.SAP_CONFIG_PATH = process.env.SAP_CONFIG_PATH;
  process.env.SAP_CONFIG_PATH = ISOLATED_CONFIG;
  fs.rmSync(ISOLATED_CONFIG, { force: true });
});

test.after(async () => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
  if (originalEnv.SAP_CONFIG_PATH === undefined) delete process.env.SAP_CONFIG_PATH;
  else process.env.SAP_CONFIG_PATH = originalEnv.SAP_CONFIG_PATH;
  fs.rmSync(ISOLATED_CONFIG, { force: true });
  globalThis.fetch = originalFetch;
  db.close();
  fs.rmSync(dbPath, { force: true });
});

test.afterEach(async () => {
  globalThis.fetch = originalFetch;
});

function configureModel() {
  testSettings['llm.base_url'] = 'https://llm.example';
  testSettings['llm.api_key'] = 'test-key';
  testSettings['llm.model'] = 'test-model';
}

function mockFetch(content) {
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify(content) } }],
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

function seed() {
  const project = createProject(db, { name: `判断点 AI-${Date.now()}-${Math.random()}` });
  const requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '做一个通用预警：支持雨量、水位、干旱，并统一推送',
    kind: 'direction',
  });
  return { project, requirement };
}

test('拆分草稿：每条必须引用原文', async () => {
  configureModel();
  const { requirement } = seed();
  mockFetch({
    items: [
      { text: '预警应通用化', verdict_tendency: 'reasonable', reason: '骨架相同', source_quote: '支持雨量、水位、干旱' },
      { text: '全部走短信', verdict_tendency: 'unreasonable', reason: '' },
    ],
    uncertainties: [],
  });

  await assert.rejects(
    () => suggestJudgments(db, requirement.requirement_id),
    (err) => err.code === 'AI_BAD_RESPONSE' && /source_quote/.test(err.message),
  );
});

test('拆分草稿：合法响应落 ai_suggestions，不建判断点', async () => {
  configureModel();
  const { requirement } = seed();
  mockFetch({
    items: [
      { text: '预警应通用化', verdict_tendency: 'reasonable', reason: '骨架相同', source_quote: '支持雨量、水位、干旱' },
      { text: '统一推送', verdict_tendency: 'uncertain', reason: '要看成本', source_quote: '并统一推送' },
    ],
    uncertainties: ['推送渠道未定'],
  });

  const { suggestion, draft } = await suggestJudgments(db, requirement.requirement_id);
  assert.equal(suggestion.kind, 'judgment_split');
  assert.equal(draft.items.length, 2);
  assert.deepEqual(draft.uncertainties, ['推送渠道未定']);
  // 草稿阶段不写业务对象
  assert.equal(listJudgments(db, requirement.requirement_id).length, 0);
});

test('采纳草稿：落为待裁决判断点，重复采纳被拒', async () => {
  configureModel();
  const { requirement } = seed();
  mockFetch({
    items: [
      { text: '预警应通用化', verdict_tendency: 'reasonable', reason: '骨架相同', source_quote: '支持雨量、水位、干旱' },
    ],
    uncertainties: [],
  });
  const { suggestion } = await suggestJudgments(db, requirement.requirement_id);

  const adopted = adoptJudgments(db, suggestion.suggestion_id, { created_by: '评审会' });
  assert.equal(adopted.items.length, 1);
  assert.equal(adopted.items[0].verdict, 'undecided');
  assert.deepEqual(judgmentSummary(db, requirement.requirement_id), {
    total: 1, reasonable: 0, unreasonable: 0, undecided: 1,
  });

  assert.throws(
    () => adoptJudgments(db, suggestion.suggestion_id, { created_by: '评审会' }),
    (err) => err.code === 'JUDGMENTS_ALREADY_ADOPTED',
  );
});

test('采纳非判断点建议被拒', async () => {
  const { createAiSuggestion } = await import('../../center/src/db/ai.mjs');
  const { project, requirement } = seed();
  const suggestion = createAiSuggestion(db, {
    project_id: project.project_id,
    requirement_id: requirement.requirement_id,
    kind: 'assessment',
    payload: { assessed_level: 'L1' },
  });
  assert.throws(
    () => adoptJudgments(db, suggestion.suggestion_id, {}),
    (err) => err.code === 'SUGGESTION_KIND_MISMATCH',
  );
});
