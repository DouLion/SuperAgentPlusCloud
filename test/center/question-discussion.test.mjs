// 问题多人协作测试：讨论只追加、详情带讨论串、参与人与场景字段。
// 设计背景：念头不清楚时是会议场景，不是单人笔记。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  openStoreAsync,
  createProject,
  createQuestion,
  addQuestionComment,
  getQuestion,
  getQuestionDetail,
  listComments,
  listQuestions,
} from '../../center/src/store.mjs';

const dbPath = path.join(os.tmpdir(), `sap-question-talk-${process.pid}-${Date.now()}.db`);

let db;

test.before(async () => {
  db = await openStoreAsync(dbPath);
});

test.after(async () => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

test('问题：登记时可带场景与参与人', async () => {
  const project = createProject(db, { name: '问题协作项目' });
  const question = createQuestion(db, {
    project_id: project.project_id,
    text: '导出是否保留同步接口',
    asked_by: 'alice',
    raised_in: 'meeting',
    participants: ['alice', 'bob'],
  });

  assert.equal(question.status, 'open');
  assert.equal(question.raised_in, 'meeting');
  assert.deepEqual(question.participants, ['alice', 'bob']);

  assert.throws(
    () => createQuestion(db, {
      project_id: project.project_id,
      text: '场景非法',
      raised_in: 'phone',
    }),
    (error) => error.code === 'QUESTION_SCENE_INVALID',
  );
});

test('问题：讨论只追加，详情带 comments 与 comment_count', async () => {
  const project = createProject(db, { name: '问题讨论项目' });
  const question = createQuestion(db, { project_id: project.project_id, text: '数据从哪来' });

  const first = addQuestionComment(db, question.question_id, { author: 'alice', text: '从数据中心' });
  assert.match(first.comment_id, /^qcm_/);

  addQuestionComment(db, question.question_id, { author: 'bob', text: '先按只读接口做' });

  const comments = listComments(db, question.question_id);
  assert.equal(comments.length, 2);
  assert.deepEqual(comments.map((row) => row.author), ['alice', 'bob']);

  const detail = getQuestionDetail(db, question.question_id);
  assert.equal(detail.comment_count, 2);
  assert.equal(detail.comments.length, 2);
  // 说话的人自动进入参与人列表。
  assert.deepEqual(getQuestion(db, question.question_id).participants, ['alice', 'bob']);

  // 追加不改变问题状态。
  assert.equal(detail.status, 'open');
});

test('问题：讨论内容不可修改（数据库层无更新接口，重复追加才是新记录）', async () => {
  const project = createProject(db, { name: '问题不可改项目' });
  const question = createQuestion(db, { project_id: project.project_id, text: '是否要灰度' });

  addQuestionComment(db, question.question_id, { author: 'alice', text: '先小流量' });
  addQuestionComment(db, question.question_id, { author: 'alice', text: '补充：按地区灰度' });

  const comments = listComments(db, question.question_id);
  assert.equal(comments.length, 2);
  assert.equal(comments[0].text, '先小流量');

  // 缺作者或正文时拒绝，避免出现无法归属的会议痕迹。
  assert.throws(() => addQuestionComment(db, question.question_id, { text: '无作者' }), /缺少必填字段/);
  assert.throws(() => addQuestionComment(db, question.question_id, { author: 'alice' }), /缺少必填字段/);
});

test('问题：列表仍可按项目与状态过滤', async () => {
  const project = createProject(db, { name: '问题列表项目' });
  createQuestion(db, { project_id: project.project_id, text: 'A' });
  createQuestion(db, { project_id: project.project_id, text: 'B' });

  assert.equal(listQuestions(db, { project_id: project.project_id }).length, 2);
  assert.equal(listQuestions(db, { project_id: project.project_id, status: 'answered' }).length, 0);
});
