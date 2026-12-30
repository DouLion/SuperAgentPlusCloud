// 待决问题：设计允许探索任务关联待决问题，而不必虚构一个已生效的主干条目。
// 设计依据 docs/03 §3/§7、docs/04 §6.1。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createTrunkItem, confirmTrunkItem } from '../../center/src/db/trunk.mjs';
import { createTask, getTask, openTask } from '../../center/src/db/tasks.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { createSubmission } from '../../center/src/db/submissions.mjs';
import {
  answerQuestion,
  createQuestion,
  dropQuestion,
  getQuestion,
  listQuestions,
} from '../../center/src/db/questions.mjs';
import { listEvents } from '../../center/src/db/events.mjs';

const dbPath = path.join(os.tmpdir(), `sap-questions-${process.pid}-${Date.now()}.db`);
const db = await openStoreAsync(dbPath);

test.after(async () => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

function seed() {
  const project = createProject(db, { name: `待决问题-${Date.now()}-${Math.random()}` });
  return { project };
}

function openExploreTask(projectId, questionId) {
  const task = createTask(db, {
    project_id: projectId,
    purpose: '探索接口边界',
    done_when: ['给出结论'],
    serves_item_ids: [],
    related_question_id: questionId,
  });
  return openTask(db, task.task_id);
}

test('登记待决问题并写事件', async () => {
  const { project } = seed();
  const question = createQuestion(db, {
    project_id: project.project_id,
    text: '导出是否需要支持异步',
    asked_by: '负责人',
  });
  assert.equal(question.status, 'open');
  assert.match(question.question_id, /^qst_/);
  const events = listEvents(db, { project_id: project.project_id, object_type: 'question' });
  assert.equal(events.length, 1);
  assert.equal(events[0].event_type, 'question.created');
});

test('任务可只关联待决问题而开放；问题必须存在且同项目', async () => {
  const { project } = seed();
  const question = createQuestion(db, { project_id: project.project_id, text: '边界在哪' });
  const task = openExploreTask(project.project_id, question.question_id);
  assert.equal(task.status, 'open');

  assert.throws(
    () => createTask(db, {
      project_id: project.project_id,
      purpose: '引用不存在的问题',
      done_when: ['x'],
      related_question_id: 'qst_missing',
    }),
    (error) => {
      assert.equal(error.code, 'QUESTION_NOT_FOUND');
      assert.equal(error.status, 400);
      return true;
    },
  );

  const other = seed();
  assert.throws(
    () => createTask(db, {
      project_id: other.project.project_id,
      purpose: '跨项目引用问题',
      done_when: ['x'],
      related_question_id: question.question_id,
    }),
    (error) => {
      assert.equal(error.code, 'QUESTION_PROJECT_MISMATCH');
      return true;
    },
  );
});

test('交付时 resolve_question：问题转为 answered，结论取提交摘要', async () => {
  const { project } = seed();
  const question = createQuestion(db, { project_id: project.project_id, text: '是否异步' });
  const task = openExploreTask(project.project_id, question.question_id);
  claimTask(db, task.task_id, 'explorer');

  createSubmission(db, {
    task_id: task.task_id,
    submitted_by: 'explorer',
    summary: '确认走异步，返回任务号',
    commit_refs: [{ repo: 'demo', hash: 'abc1234' }],
    resolve_question: true,
  });

  const answered = getQuestion(db, question.question_id);
  assert.equal(answered.status, 'answered');
  assert.equal(answered.answer, '确认走异步，返回任务号');
  assert.equal(answered.answered_by, 'explorer');
  assert.ok(answered.answered_at);
});

test('任务没有关联问题却要求 resolve：QUESTION_NOT_LINKED', async () => {
  const { project } = seed();
  const item = confirmTrunkItem(db, createTrunkItem(db, {
    project_id: project.project_id, kind: 'capability', statement: '可导出',
  }).item_id, { confirmed_by: 'owner' });
  const task = openTask(db, createTask(db, {
    project_id: project.project_id,
    purpose: '实现导出',
    done_when: ['可导出'],
    serves_item_ids: [item.item_id],
  }).task_id);
  claimTask(db, task.task_id, 'worker');

  assert.throws(
    () => createSubmission(db, {
      task_id: task.task_id,
      submitted_by: 'worker',
      summary: '做完了',
      commit_refs: [{ repo: 'demo', hash: 'deadbee' }],
      resolve_question: true,
    }),
    (error) => {
      assert.equal(error.code, 'QUESTION_NOT_LINKED');
      assert.equal(error.status, 400);
      return true;
    },
  );
  // 事务回滚：提交未落库，任务仍是 claimed。
  assert.equal(getTask(db, task.task_id).status, 'claimed');
});

test('回答与作废：作废必须给理由，已作废不能再回答', async () => {
  const { project } = seed();
  const question = createQuestion(db, { project_id: project.project_id, text: '要不要多租户' });
  const answered = answerQuestion(db, question.question_id, { answer: '一期不做', answered_by: '负责人' });
  assert.equal(answered.status, 'answered');
  assert.throws(
    () => answerQuestion(db, question.question_id, { answer: '再答一次' }),
    (error) => {
      assert.equal(error.code, 'QUESTION_ALREADY_ANSWERED');
      return true;
    },
  );

  const second = createQuestion(db, { project_id: project.project_id, text: '废弃的问题' });
  assert.throws(() => dropQuestion(db, second.question_id, {}), /reason/);
  const dropped = dropQuestion(db, second.question_id, { reason: '需求取消了', by: '负责人' });
  assert.equal(dropped.status, 'dropped');
  assert.equal(dropped.drop_reason, '需求取消了');
  assert.throws(
    () => answerQuestion(db, second.question_id, { answer: 'x' }),
    (error) => {
      assert.equal(error.code, 'QUESTION_DROPPED');
      return true;
    },
  );
});

test('列表按项目与状态过滤', async () => {
  const { project } = seed();
  const first = createQuestion(db, { project_id: project.project_id, text: 'A' });
  createQuestion(db, { project_id: project.project_id, text: 'B' });
  answerQuestion(db, first.question_id, { answer: 'A 已定' });

  assert.equal(listQuestions(db, { project_id: project.project_id }).length, 2);
  assert.equal(listQuestions(db, { project_id: project.project_id, status: 'open' }).length, 1);
  assert.equal(listQuestions(db, { project_id: project.project_id, status: 'answered' }).length, 1);
});
