#!/usr/bin/env node
// 历史对话回填：把 data/agent-sessions 里各会话的 user/assistant 消息补进
// member_chat_messages（成员画像的数据源）。
//
// 用法（在 Center 容器里跑，或本机配好 SAP_CENTER_DB 后跑）：
//   node center/bin/backfill-member-chat.mjs
//   node center/bin/backfill-member-chat.mjs --dirs /data/agent-sessions,/app/center/data/agent-sessions
//
// 幂等：以 message_id 为主键冲突忽略，重复跑 inserted=0；只读会话文件，不改不动。

import fs from 'node:fs';
import { openStoreAsync } from '../src/store.mjs';
import { resolveConfig } from '../src/config.mjs';
import { backfillMemberChatMessages } from '../src/db/member-memory.mjs';

/** 默认扫描的会话根目录：容器挂载的 /data 优先，其次镜像里的旧路径。 */
const DEFAULT_DIRS = ['/data/agent-sessions', '/app/center/data/agent-sessions'];

const args = process.argv.slice(2);
const dirsArgIndex = args.indexOf('--dirs');
const dirs = dirsArgIndex >= 0 && args[dirsArgIndex + 1]
  ? args[dirsArgIndex + 1].split(',').map((one) => one.trim()).filter(Boolean)
  : DEFAULT_DIRS.filter((one) => fs.existsSync(one));

if (dirs.length === 0) {
  console.error(`[backfill] 没有可扫描的会话目录（默认找 ${DEFAULT_DIRS.join(' 与 ')}），退出`);
  process.exit(1);
}

const db = await openStoreAsync(resolveConfig().db);
console.log(`[backfill] 扫描目录：${dirs.join('、')}`);

const total = { scanned: 0, inserted: 0, skipped: 0 };
for (const dir of dirs) {
  const result = backfillMemberChatMessages(db, [dir]);
  total.scanned += result.scanned;
  total.inserted += result.inserted;
  total.skipped += result.skipped;
  console.log(
    `[backfill] ${dir}：扫到 ${result.scanned} 条，入库 ${result.inserted} 条，跳过 ${result.skipped} 条`,
  );
}

console.log(
  `[backfill] 汇总：扫到 ${total.scanned} 条，入库 ${total.inserted} 条，跳过 ${total.skipped} 条`,
);
db.close?.();
