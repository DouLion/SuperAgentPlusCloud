// 方言工作线程：在独立线程里跑真正的数据库驱动，把异步调用变成主线程可同步等待的调用。
//
// 为什么需要这一层：
//   center/src/db/*.mjs 里有几百处 `db.prepare(sql).get(...)` / `.all(...)` 是同步写法。
//   SQLite 的 node:sqlite 本身就是同步 API，所以一直没问题；PostgreSQL / MySQL 的驱动是异步的，
//   如果要求业务层全部改成 async，等于把整个数据访问层翻一遍（几百个调用点，回归风险高）。
//
//   所以这里用「工作线程 + SharedArrayBuffer + Atomics.wait」把异步驱动桥接成同步调用：
//     · 主线程发请求 → Atomics.wait 阻塞等待 → 工作线程执行完写回结果 → 主线程继续。
//     · 业务代码完全不用改，三种数据库对它们来说是同一个同步外观。
//
// 代价（必须清楚）：
//   · 主线程在等待期间无法处理其他请求 —— 对内部自用、并发量低的工作台可以接受；
//     如果将来要做高并发，把 db/*.mjs 改成 async 即可，方言实现本身不用动。
//   · 参数与结果走 JSON 序列化，Date 会变成 ISO 字符串（项目本来就统一用 ISO 字符串）。
//
// 这个文件跑在 worker 线程里，不导出给业务层。

import { parentPort } from 'node:worker_threads';
import { createDialectAsync } from '../dialect.mjs';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** 把结果或错误写回共享内存，并唤醒主线程。 */
function reply(message, payload) {
  const bytes = encoder.encode(JSON.stringify(payload));
  const data = new Uint8Array(message.data);
  if (bytes.length > data.length) {
    throw new Error(`方言工作线程返回值超过共享内存上限（${data.length} 字节）`);
  }
  data.set(bytes);
  Atomics.store(message.status, 1, bytes.length);
  Atomics.store(message.status, 0, 2);
  Atomics.notify(message.status, 0);
}

/** 把 Error 压成可跨线程传输的形状（保留 code / status，业务层靠它们分支）。 */
function serializeError(error) {
  return {
    name: error?.name ?? 'Error',
    message: error?.message ?? String(error),
    code: error?.code,
    status: error?.status,
    errcode: error?.errcode,
  };
}

let dialect = null;

parentPort.on('message', async (message) => {
  try {
    switch (message.type) {
      case 'open': {
        dialect = await createDialectAsync(message.config);
        reply(message, { ok: true, value: { type: dialect.type } });
        break;
      }
      case 'exec': {
        const value = await dialect.exec(message.sql);
        reply(message, { ok: true, value: value ?? null });
        break;
      }
      case 'get': {
        const value = await dialect.prepare(message.sql).get(...(message.params ?? []));
        reply(message, { ok: true, value: value ?? null });
        break;
      }
      case 'all': {
        const value = await dialect.prepare(message.sql).all(...(message.params ?? []));
        reply(message, { ok: true, value: value ?? [] });
        break;
      }
      case 'run': {
        const value = await dialect.prepare(message.sql).run(...(message.params ?? []));
        reply(message, { ok: true, value: value ?? { changes: 0, lastInsertRowid: null } });
        break;
      }
      case 'begin': {
        await dialect.exec('BEGIN');
        reply(message, { ok: true, value: null });
        break;
      }
      case 'commit': {
        await dialect.exec('COMMIT');
        reply(message, { ok: true, value: null });
        break;
      }
      case 'rollback': {
        await dialect.exec('ROLLBACK');
        reply(message, { ok: true, value: null });
        break;
      }
      case 'savepoint': {
        await dialect.exec(`SAVEPOINT ${message.name}`);
        reply(message, { ok: true, value: null });
        break;
      }
      case 'release': {
        await dialect.exec(`RELEASE SAVEPOINT ${message.name}`);
        reply(message, { ok: true, value: null });
        break;
      }
      case 'rollbackTo': {
        await dialect.exec(`ROLLBACK TO SAVEPOINT ${message.name}`);
        reply(message, { ok: true, value: null });
        break;
      }
      case 'listTables': {
        reply(message, { ok: true, value: await dialect.listTables() });
        break;
      }
      case 'listColumns': {
        reply(message, { ok: true, value: await dialect.listColumns(message.table) });
        break;
      }
      case 'checkIntegrity': {
        reply(message, { ok: true, value: await dialect.checkIntegrity() });
        break;
      }
      case 'defineIndex': {
        await dialect.defineIndex(message.sql);
        reply(message, { ok: true, value: null });
        break;
      }
      case 'findCheckConstraint': {
        reply(message, { ok: true, value: await dialect.findCheckConstraint(message.table, message.column) });
        break;
      }
      case 'checkConstraintHas': {
        reply(message, {
          ok: true,
          value: await dialect.checkConstraintHas(message.table, message.column, message.values),
        });
        break;
      }
      case 'replaceCheckConstraint': {
        await dialect.replaceCheckConstraint(message.table, message.column, message.values);
        reply(message, { ok: true, value: null });
        break;
      }
      case 'dropCheckConstraint': {
        await dialect.dropCheckConstraint(message.table, message.name);
        reply(message, { ok: true, value: null });
        break;
      }
      case 'addCheckConstraint': {
        await dialect.addCheckConstraint(message.table, message.column, message.values);
        reply(message, { ok: true, value: null });
        break;
      }
      case 'replaceTable': {
        await dialect.replaceTable(message.table, message.ddl, message.columns ?? null, message.expressions ?? {});
        reply(message, { ok: true, value: null });
        break;
      }
      case 'dropTable': {
        await dialect.dropTable(message.table);
        reply(message, { ok: true, value: null });
        break;
      }
      case 'shutdown': {
        reply(message, { ok: true, value: null });
        try { dialect?.close(); } catch { /* 忽略关闭失败 */ }
        // 给连接 end() 一点时间，然后退出工作线程。
        setTimeout(() => process.exit(0), 50);
        break;
      }
      default:
        reply(message, { ok: false, error: serializeError(new Error(`未知的工作线程指令：${message.type}`)) });
    }
  } catch (error) {
    reply(message, { ok: false, error: serializeError(error) });
  }
});
