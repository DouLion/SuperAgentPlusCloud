#!/usr/bin/env node
// 数据库方言冒烟：在 sqlite / postgres / mysql 上跑同一套业务操作。
//
// 用法：
//   node test/center/db-smoke.mjs          # 只测 SQLite（默认，不需要外部服务）
//   node test/center/db-smoke.mjs all      # 三库都测（需要 PG/MySQL 容器已启动）
//   npm run db:smoke                       # 同上（SQLite）
//   npm run db:smoke -- all                # 三库
//
// 与 `npm test` 的区别：
//   · 本脚本验证的是「真实数据库上的真实业务链路」，需要外部数据库，所以不进默认测试集；
//   · `npm test` 覆盖 SQLite 路径与方言层的纯函数逻辑（SQL 重写、schema 翻译）。
//
// 目的：验证的不只是「能连上」，而是 db/*.mjs 的真实查询在三种方言上都能跑通——
// 占位符、UPSERT、日期算术、聚合函数、事务，这些是最容易在换库时出问题的地方。

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject, listProjects } from '../../center/src/db/projects.mjs';
import { createActor, addMember, listActors } from '../../center/src/db/actors.mjs';
import { setCapability, listCapabilities, matchActors } from '../../center/src/db/capabilities.mjs';
import { createRequirement, listRequirements } from '../../center/src/db/requirements.mjs';
import { createTask, listTasks, openTask } from '../../center/src/db/tasks.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { createTrunkItem, listTrunkItems } from '../../center/src/db/trunk.mjs';
import { createNotification, listNotifications, unreadCount } from '../../center/src/db/notifications.mjs';
import { setSetting, getSetting, readSettings } from '../../center/src/db/settings.mjs';
import { healthReport } from '../../center/src/reliability/backup.mjs';
import { reserveCommand, finishCommand, findCommand } from '../../center/src/protocol/idempotency.mjs';

const PG_URL = process.env.SAP_SMOKE_PG_URL ?? 'postgres://sap:sap@127.0.0.1:5433/sap_smoke';
const MYSQL_URL = process.env.SAP_SMOKE_MYSQL_URL ?? 'mysql://sap:sap@127.0.0.1:3307/sap_smoke';

const targets = process.argv[2] === 'all'
  ? [
      { name: 'sqlite', config: { type: 'sqlite', database: path.join(os.tmpdir(), `smoke-${process.pid}.db`) } },
      { name: 'postgres', config: { type: 'postgres', connectionString: PG_URL } },
      { name: 'mysql', config: { type: 'mysql', connectionString: MYSQL_URL } },
    ]
  : [{ name: 'sqlite', config: { type: 'sqlite', database: path.join(os.tmpdir(), `smoke-${process.pid}.db`) } }];

const results = [];

for (const target of targets) {
  const steps = [];
  const step = async (label, fn) => {
    try {
      const value = await fn();
      steps.push({ label, ok: true, value });
      return value;
    } catch (error) {
      steps.push({ label, ok: false, error: `${error.code ?? ''} ${error.message}`.trim() });
      throw error;
    }
  };

  let db = null;
  try {
    db = await step('连接与迁移', () => openStoreAsync(target.config));

    const project = await step('建项目', () => createProject(db, { name: `冒烟项目-${target.name}`, purpose: '验证方言' }));
    const actor = await step('建成员', () => createActor(db, { type: 'human', display_name: `成员-${target.name}` }));
    await step('加项目成员', () => addMember(db, project.project_id, { actor_id: actor.actor_id, roles: ['owner'] }));
    await step('设置能力', () => setCapability(db, actor.actor_id, { key: 'water_model', level: 'expert' }));
    await step('列能力', () => listCapabilities(db, actor.actor_id));
    await step('能力匹配', () => matchActors(db, { project_id: project.project_id, required_keys: ['water_model'] }));

    const requirement = await step('建需求', () => createRequirement(db, {
      project_id: project.project_id,
      raw_text: '方言冒烟需求：三种数据库都要能跑通同一套业务操作。',
      raised_by: actor.actor_id,
    }));
    await step('列需求', () => listRequirements(db, { project_id: project.project_id }));

    const task = await step('建任务', () => createTask(db, {
      project_id: project.project_id,
      requirement_id: requirement.requirement_id,
      purpose: '方言冒烟任务',
      done_when: ['三种数据库上都能创建并查询任务'],
      owner_id: actor.actor_id,
    }));
    await step('列任务', () => listTasks(db, { project_id: project.project_id }));
    await step('开放任务', () => openTask(db, task.task_id));
    await step('认领任务', () => claimTask(db, task.task_id, actor.actor_id, { role: 'owner' }));

    await step('建主干条目', () => createTrunkItem(db, {
      project_id: project.project_id,
      kind: 'architecture_decision',
      statement: '方言层收口数据库差异',
      scope: 'project',
      topic: '数据库',
      granularity: 'rule',
    }));
    await step('列主干条目', () => listTrunkItems(db, { project_id: project.project_id }));

    await step('写通知', () => createNotification(db, {
      actor_id: actor.actor_id,
      kind: 'task_available',
      title: '冒烟通知',
      dedupe_key: `smoke-${target.name}-${task.task_id}`,
    }));
    await step('通知未读数', () => unreadCount(db, actor.actor_id));
    await step('列通知', () => listNotifications(db, { actor_id: actor.actor_id }));

    await step('写配置', () => setSetting(db, 'llm.model', `smoke-${target.name}`, 'smoke'));
    await step('读配置', () => getSetting(db, 'llm.model'));
    await step('读全部配置', () => readSettings(db));

    await step('幂等命令预占', () => reserveCommand(db, {
      command_id: `cmd-${target.name}-1`,
      actor_id: actor.actor_id,
      method: 'POST',
      path: '/probe',
      payload_digest: 'digest',
    }));
    await step('幂等命令完成', () => finishCommand(db, {
      command_id: `cmd-${target.name}-1`,
      status_code: 200,
      response_body: '{"ok":true}',
    }));
    await step('幂等命令读取', () => findCommand(db, `cmd-${target.name}-1`));

    // 日期算术：reviews 的 SLA 截止时间用了 datetime(...) 与 julianday(...)。
    await step('日期算术（SLA 表达式）', async () => db.prepare(
      `SELECT datetime(?, '+' || (48) || ' hours') AS sla_deadline,
              MAX(0, CAST(ROUND((julianday(?) - julianday(?)) * 86400.0) AS INTEGER)) AS age_seconds`,
    ).get('2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z', '2026-01-01T00:00:00.000Z'));

    // UPSERT：同一键写两次，第二次走冲突分支。
    await step('UPSERT 幂等', async () => {
      await setCapability(db, actor.actor_id, { key: 'upsert_probe', level: 'basic' });
      await setCapability(db, actor.actor_id, { key: 'upsert_probe', level: 'expert' });
      const caps = await listCapabilities(db, actor.actor_id);
      return caps.find((one) => one.capability_key === 'upsert_probe')?.level;
    });

    await step('聚合函数', () => db.prepare('SELECT COUNT(*) AS n FROM projects').all());

    await step('事务回滚', async () => {
      try {
        await db.transaction(async () => {
          await setSetting(db, 'llm.model', 'should-rollback', 'smoke');
          throw new Error('probe-rollback');
        });
      } catch {
        // 预期回滚
      }
      return getSetting(db, 'llm.model');
    });

    await step('健康报告', () => healthReport(db));
    await step('列表接口', () => listProjects(db, {}));
    await step('成员列表', () => listActors(db, {}));

    results.push({ target: target.name, ok: true, steps });
    console.log(`\n=== ${target.name}: 通过（${steps.length} 步）===`);
    for (const item of steps) console.log(`  ok   ${item.label}`);
  } catch (error) {
    results.push({ target: target.name, ok: false, steps });
    console.log(`\n=== ${target.name}: 失败 ===`);
    for (const item of steps) {
      console.log(`  ${item.ok ? 'ok  ' : 'FAIL'} ${item.label}${item.error ? ` — ${item.error}` : ''}`);
    }
  } finally {
    try { db?.close(); } catch { /* 忽略 */ }
  }
}

for (const target of targets) {
  if (target.name === 'sqlite' && target.config.database) {
    try { fs.rmSync(target.config.database, { force: true }); } catch { /* 忽略 */ }
  }
}

const failed = results.filter((one) => !one.ok);
console.log(`\n${results.length - failed.length}/${results.length} 个库通过`);
process.exit(failed.length === 0 ? 0 : 1);