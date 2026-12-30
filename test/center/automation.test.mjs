// 自动化任务：定时运行 / 临时手动运行，平台侧与项目侧。
// 覆盖规则解析（rrule 子集）、任务与运行记录的存储、以及到点触发。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import {
  advanceTaskSchedule,
  createAutomationTask,
  deleteAutomationTask,
  finishAutomationRun,
  getAutomationTask,
  hasRunningRun,
  listAutomationRuns,
  listAutomationTasks,
  listDueTasks,
  startAutomationRun,
  updateAutomationTask,
} from '../../center/src/db/automation.mjs';
import { describeSchedule, nextRun, parseSchedule, upcomingRuns } from '../../center/src/schedule/rrule.mjs';
import { recoverInterruptedRuns, tickAutomation } from '../../center/src/schedule/runner.mjs';

const dbPath = path.join(os.tmpdir(), `sap-automation-${process.pid}-${Date.now()}.db`);
const db = await openStoreAsync(dbPath);

test.after(async () => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

function dailyRule({ hour = 9, minute = 0, start = '20260101T090000' } = {}) {
  return [
    `DTSTART;TZID=Asia/Shanghai:${start}`,
    `RRULE:FREQ=DAILY;BYHOUR=${hour};BYMINUTE=${minute}`,
  ].join('\n');
}

// ---------------------------------------------------------------- 规则解析

test('每天 09:00（Asia/Shanghai）换算成 UTC 01:00', () => {
  const rule = parseSchedule(dailyRule(), { timezone: 'Asia/Shanghai' });
  assert.equal(rule.timezone, 'Asia/Shanghai');
  assert.equal(describeSchedule(rule), '每天 09:00');

  const next = nextRun(rule, new Date('2026-01-01T00:30:00Z'));
  assert.equal(next.toISOString(), '2026-01-01T01:00:00.000Z');

  const again = nextRun(rule, next);
  assert.equal(again.toISOString(), '2026-01-02T01:00:00.000Z');
});

test('每周一、三、五 08:30 只在指定星期触发', () => {
  const rule = parseSchedule(
    'DTSTART;TZID=Asia/Shanghai:20260105T083000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;BYHOUR=8;BYMINUTE=30',
    { timezone: 'Asia/Shanghai' },
  );
  // 2026-01-05 是周一；从它之后取 4 次，应当是 一、三、五、下周一
  const runs = upcomingRuns(rule, { count: 4, after: new Date('2026-01-05T00:00:00Z') });
  const days = runs.map((one) => one.toISOString().slice(0, 10));
  assert.deepEqual(days, ['2026-01-05', '2026-01-07', '2026-01-09', '2026-01-12']);
  for (const one of runs) assert.equal(one.toISOString().slice(11, 16), '00:30');
});

test('每月 1 日 09:00 跨月正确', () => {
  const rule = parseSchedule(
    'DTSTART;TZID=Asia/Shanghai:20260101T090000\nRRULE:FREQ=MONTHLY;BYMONTHDAY=1;BYHOUR=9;BYMINUTE=0',
    { timezone: 'Asia/Shanghai' },
  );
  const runs = upcomingRuns(rule, { count: 3, after: new Date('2026-01-15T00:00:00Z') });
  assert.deepEqual(
    runs.map((one) => one.toISOString().slice(0, 10)),
    ['2026-02-01', '2026-03-01', '2026-04-01'],
  );
});

test('COUNT 到次数就停', () => {
  const rule = parseSchedule(
    'DTSTART;TZID=Asia/Shanghai:20260101T090000\nRRULE:FREQ=DAILY;COUNT=3;BYHOUR=9;BYMINUTE=0',
    { timezone: 'Asia/Shanghai' },
  );
  const runs = upcomingRuns(rule, { count: 10, after: new Date('2026-01-01T00:00:00Z') });
  assert.equal(runs.length, 3);
  assert.equal(nextRun(rule, new Date('2026-01-03T02:00:00Z')), null);
});

test('非法规则给中文错误', () => {
  assert.throws(() => parseSchedule('RRULE:FREQ=DAILY', {}), /DTSTART/);
  assert.throws(() => parseSchedule('DTSTART:20260101T090000\nRRULE:FREQ=HOURLY', {}), /暂不支持/);
  assert.throws(
    () => parseSchedule('DTSTART;TZID=Mars/Base:20260101T090000\nRRULE:FREQ=DAILY', {}),
    /时区/,
  );
});

// ---------------------------------------------------------------- 任务存储

function seedProject() {
  return createProject(db, { name: `自动化测试项目-${Date.now()}-${Math.random()}` });
}

test('平台侧任务挂在系统项目上，项目侧任务挂在自己的项目上', () => {
  const platform = createAutomationTask(db, {
    scope: 'platform',
    title: '平台侧日报',
    prompt: '汇总今天的平台待办',
    execution_mode: 'scheduled',
    rrule: dailyRule(),
    created_by: '测试',
  });
  assert.equal(platform.scope, 'platform');
  assert.equal(platform.project_id, 'prj_platform');
  assert.equal(platform.execution_mode, 'scheduled');
  assert.ok(platform.next_run_at, '定时任务应当算出下次执行时间');

  const project = seedProject();
  const scoped = createAutomationTask(db, {
    scope: 'project',
    project_id: project.project_id,
    title: '项目侧周报',
    prompt: '汇总本周需求进展',
    execution_mode: 'manual',
    created_by: '测试',
  });
  assert.equal(scoped.project_id, project.project_id);
  assert.equal(scoped.execution_mode, 'manual');
  assert.equal(scoped.next_run_at, null, '手动任务没有下次执行时间');
});

test('项目侧任务缺项目、定时任务缺规则都要报错', () => {
  assert.throws(
    () => createAutomationTask(db, { scope: 'project', title: 'x', prompt: 'y', execution_mode: 'manual' }),
    /必须指定所属项目/,
  );
  assert.throws(
    () => createAutomationTask(db, {
      scope: 'platform', title: 'x', prompt: 'y', execution_mode: 'scheduled',
    }),
    /必须填写执行时间/,
  );
  assert.throws(
    () => createAutomationTask(db, { scope: 'platform', title: '', prompt: 'y', execution_mode: 'manual' }),
    /名称不能为空/,
  );
});

test('列表按范围过滤并分页', () => {
  const project = seedProject();
  for (let i = 0; i < 3; i += 1) {
    createAutomationTask(db, {
      scope: 'project',
      project_id: project.project_id,
      title: `分页任务-${i}`,
      prompt: 'x',
      execution_mode: 'manual',
    });
  }
  const all = listAutomationTasks(db, { scope: 'project', project_id: project.project_id });
  assert.equal(all.length, 3);

  const page = listAutomationTasks(db, {
    scope: 'project',
    project_id: project.project_id,
    page: 1,
    page_size: 2,
  });
  assert.equal(page.total, 3);
  assert.equal(page.items.length, 2);
  assert.equal(page.page, 1);
});

test('改规则会重算下次执行时间，停用后清空', () => {
  const task = createAutomationTask(db, {
    scope: 'platform',
    title: '改规则',
    prompt: 'x',
    execution_mode: 'scheduled',
    rrule: dailyRule({ hour: 9 }),
  });
  const disabled = updateAutomationTask(db, task.task_id, { enabled: false });
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.next_run_at, null);

  const enabled = updateAutomationTask(db, task.task_id, { enabled: true });
  assert.equal(enabled.enabled, true);
  assert.ok(enabled.next_run_at);

  const manual = updateAutomationTask(db, task.task_id, { execution_mode: 'manual' });
  assert.equal(manual.execution_mode, 'manual');
  assert.equal(manual.rrule, null);
  assert.equal(manual.next_run_at, null);
});

test('删除任务连同运行记录', () => {
  const task = createAutomationTask(db, {
    scope: 'platform',
    title: '待删除',
    prompt: 'x',
    execution_mode: 'manual',
  });
  const run = startAutomationRun(db, { taskId: task.task_id, triggerType: 'manual', actorId: '测试' });
  assert.equal(hasRunningRun(db, task.task_id), true);
  finishAutomationRun(db, run.run_id, { status: 'succeeded', summary: '跑完了' });
  assert.equal(hasRunningRun(db, task.task_id), false);

  deleteAutomationTask(db, task.task_id);
  assert.equal(getAutomationTask(db, task.task_id), null);
  const runs = listAutomationRuns(db, { task_id: task.task_id });
  assert.equal(runs.length, 0);
});

// ---------------------------------------------------------------- 到点触发

test('到点触发：拉起一次、推进下次时间、不重复跑', () => {
  const task = createAutomationTask(db, {
    scope: 'platform',
    title: '到点触发',
    prompt: 'x',
    execution_mode: 'scheduled',
    rrule: dailyRule(),
  });
  // 把下次执行时间拨到过去，模拟到点
  db.prepare('UPDATE automation_tasks SET next_run_at = ? WHERE task_id = ?')
    .run('2026-01-01T00:00:00.000Z', task.task_id);

  const started = [];
  const execute = (handle, dueTask, options) => {
    started.push({ taskId: dueTask.task_id, triggerType: options.triggerType });
    const run = startAutomationRun(handle, { taskId: dueTask.task_id, triggerType: options.triggerType });
    finishAutomationRun(handle, run.run_id, { status: 'succeeded', summary: 'ok' });
  };

  const first = tickAutomation(db, new Date('2026-01-01T01:30:00Z'), { execute });
  assert.equal(first.started, 1);
  assert.equal(started[0].triggerType, 'schedule');

  const after = getAutomationTask(db, task.task_id);
  assert.ok(after.next_run_at > '2026-01-01T01:30:00.000Z', '下次执行时间应当已经推到未来');

  // 同一时刻再扫一次：不该重复触发
  const second = tickAutomation(db, new Date('2026-01-01T01:30:00Z'), { execute });
  assert.equal(second.started, 0);
  assert.equal(started.length, 1);
});

test('上一轮还在跑时不叠一轮', () => {
  const task = createAutomationTask(db, {
    scope: 'platform',
    title: '并发保护',
    prompt: 'x',
    execution_mode: 'scheduled',
    rrule: dailyRule(),
  });
  db.prepare('UPDATE automation_tasks SET next_run_at = ? WHERE task_id = ?')
    .run('2026-01-01T00:00:00.000Z', task.task_id);
  startAutomationRun(db, { taskId: task.task_id, triggerType: 'schedule' });

  const started = [];
  const result = tickAutomation(db, new Date('2026-01-01T01:30:00Z'), {
    execute: (handle, dueTask, options) => {
      started.push(dueTask.task_id);
      startAutomationRun(handle, { taskId: dueTask.task_id, triggerType: options.triggerType });
    },
  });
  assert.equal(result.skipped, 1);
  assert.equal(started.length, 0);
  // 跳过的这一轮也要推进时间，否则每个 tick 都会撞一次
  assert.ok(getAutomationTask(db, task.task_id).next_run_at > '2026-01-01T01:30:00.000Z');
});

test('规则坏掉时停用任务，不让它每个 tick 报错', () => {
  const task = createAutomationTask(db, {
    scope: 'platform',
    title: '坏规则',
    prompt: 'x',
    execution_mode: 'scheduled',
    rrule: dailyRule(),
  });
  db.prepare('UPDATE automation_tasks SET rrule = ?, next_run_at = ? WHERE task_id = ?')
    .run('DTSTART;TZID=Asia/Shanghai:20260101T090000\nRRULE:FREQ=DAILY;BYHOUR=99', '2026-01-01T00:00:00.000Z', task.task_id);

  const result = tickAutomation(db, new Date('2026-01-01T01:30:00Z'), { execute: () => {} });
  assert.equal(result.failed, 1);
  const after = getAutomationTask(db, task.task_id);
  assert.equal(after.enabled, false);
  assert.equal(after.next_run_at, null);
});

test('重启后把残留的 running 运行标成失败', () => {
  const task = createAutomationTask(db, {
    scope: 'platform',
    title: '中断恢复',
    prompt: 'x',
    execution_mode: 'manual',
  });
  const run = startAutomationRun(db, { taskId: task.task_id, triggerType: 'manual' });
  assert.equal(hasRunningRun(db, task.task_id), true);

  const recovered = recoverInterruptedRuns(db);
  // 前一个用例也留着一条 running：这里只要求本次这条被收掉
  assert.ok(recovered >= 1);
  assert.equal(hasRunningRun(db, task.task_id), false);
  const rows = listAutomationRuns(db, { task_id: task.task_id });
  assert.equal(rows[0].status, 'failed');
  assert.match(rows[0].error, /中断/);
});

test('没到点的任务不会被扫出来', () => {
  const task = createAutomationTask(db, {
    scope: 'platform',
    title: '未来任务',
    prompt: 'x',
    execution_mode: 'scheduled',
    rrule: dailyRule(),
  });
  const due = listDueTasks(db, new Date('2020-01-01T00:00:00Z'));
  assert.equal(due.some((one) => one.task_id === task.task_id), false);

  const next = advanceTaskSchedule(db, getAutomationTask(db, task.task_id), new Date('2026-01-01T01:30:00Z'));
  assert.ok(next > '2026-01-01T01:30:00.000Z');
});
