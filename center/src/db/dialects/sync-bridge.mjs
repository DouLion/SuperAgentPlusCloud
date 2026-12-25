// 同步桥：把工作线程里的异步方言包装成主线程可调用的同步外观。
//
// 用法（业务层无感知）：
//   const db = createSyncBridge({ type: 'postgres', connectionString: '...' });
//   db.prepare('SELECT * FROM projects WHERE project_id = ?').get(id);   // 同步返回
//
// 实现要点：
//   · 主线程与工作线程共享一块 status（Int32Array）和一块 data（结果字节）。
//   · 每次调用：写请求 → postMessage → Atomics.wait 阻塞 → 工作线程回写 → 继续。
//   · Atomics.wait 本身就阻塞了主线程，所以调用天然串行，不需要再排队列。
//     （早期版本用 Promise 队列包了一层，结果返回的是 Promise，业务层拿不到值，已移除。）
//
// 详细背景见 worker.mjs 顶部注释。

import { Worker } from 'node:worker_threads';
import { codedError } from '../json.mjs';

const WORKER_URL = new URL('./worker.mjs', import.meta.url);
const STATUS_BYTES = 8;
const DATA_BYTES = 1024 * 1024;

/** 把 Error 从工作线程还原成主线程的 Error（保留 code / status）。 */
function reviveError(payload) {
  const error = new Error(payload?.message ?? '数据库操作失败');
  if (payload?.name) error.name = payload.name;
  if (payload?.code) error.code = payload.code;
  if (payload?.status) error.status = payload.status;
  if (payload?.errcode) error.errcode = payload.errcode;
  return error;
}

/**
 * 创建工作线程方言的同步外观。
 * @param {object} config createDialectAsync 的配置（type + connectionString/database）
 * @returns {object} 与异步方言同形状的同步外观
 */
export function createSyncBridge(config) {
  const status = new Int32Array(new SharedArrayBuffer(STATUS_BYTES));
  const data = new SharedArrayBuffer(DATA_BYTES);
  const worker = new Worker(WORKER_URL);

  let closed = false;
  /** 事务嵌套深度：0 = 非事务，>0 = 已在事务里（用 SAVEPOINT）。 */
  const state = { depth: 0 };

  /** 向工作线程发一条指令并同步等待结果。 */
  function call(message) {
    if (closed) throw codedError('DB_CLOSED', '数据库连接已关闭', 500);
    Atomics.store(status, 0, 0);
    Atomics.store(status, 1, 0);
    worker.postMessage({ ...message, status, data });

    // 工作线程可能先置 1 再置 2；必须等到 2（结果已写完）。
    for (;;) {
      const current = Atomics.load(status, 0);
      if (current === 2) break;
      const result = Atomics.wait(status, 0, current, 120_000);
      if (result === 'timed-out') {
        throw codedError('DB_WORKER_TIMEOUT', `数据库操作超时：${message.type}`, 500);
      }
    }

    const length = Atomics.load(status, 1);
    const bytes = new Uint8Array(data).slice(0, length);
    let payload;
    try {
      payload = JSON.parse(new TextDecoder().decode(bytes));
    } catch (error) {
      throw codedError('DB_WORKER_PROTOCOL', `工作线程返回了无法解析的结果：${error.message}`, 500);
    }
    if (!payload?.ok) throw reviveError(payload?.error);
    return payload.value;
  }

  // 打开连接：失败时把工作线程收掉再抛，避免留下僵尸线程。
  try {
    call({ type: 'open', config });
  } catch (error) {
    worker.terminate().catch(() => undefined);
    throw error;
  }

  // 方言名在构造 facade 前就算好：placeholder / jsonType 等箭头函数会引用它，
  // 直接引用 facade 会踩到暂时性死区（Cannot access 'facade' before initialization）。
  const dialectType = config.type === 'postgres' || config.type === 'postgresql' ? 'postgres' : 'mysql';

  const facade = {
    type: dialectType,
    dialect: null,
    bridged: true,
    isReadOnly: Boolean(config.readOnly),

    placeholder: (n) => (dialectType === 'postgres' ? `$${n}` : '?'),
    jsonType: () => (dialectType === 'postgres' ? 'jsonb' : 'json'),
    nowExpression: () => (dialectType === 'postgres' ? 'now()' : 'CURRENT_TIMESTAMP'),
    supportsReturning: dialectType === 'postgres',

    // 工作线程里已经执行过 SQL 重写与 schema 翻译，这里原样透传。
    rewrite: (sql) => String(sql ?? ''),
    translateSchema: (schema) => schema,

    exec(sql) {
      return call({ type: 'exec', sql: String(sql ?? '') });
    },

    prepare(sql) {
      const text = String(sql ?? '');
      return {
        sql: text,
        get: (...params) => call({ type: 'get', sql: text, params }),
        all: (...params) => call({ type: 'all', sql: text, params }),
        run: (...params) => call({ type: 'run', sql: text, params }),
      };
    },

    /**
     * 事务；嵌套时用 SAVEPOINT。
     * 事务边界直接同步下发（不排队），回调里的语句照常走 call()。
     */
    transaction(fn) {
      const depth = state.depth;
      const savepoint = `sp_${depth}`;
      if (depth === 0) call({ type: 'begin' });
      else call({ type: 'savepoint', name: savepoint });
      state.depth = depth + 1;

      const settle = () => {
        if (depth === 0) call({ type: 'commit' });
        else call({ type: 'release', name: savepoint });
      };
      const fail = () => {
        if (depth === 0) call({ type: 'rollback' });
        else call({ type: 'rollbackTo', name: savepoint });
      };

      let result;
      try {
        result = fn();
      } catch (error) {
        state.depth = depth;
        fail();
        throw error;
      }

      if (!result || typeof result.then !== 'function') {
        state.depth = depth;
        settle();
        return result;
      }
      return result.then(
        (value) => { state.depth = depth; settle(); return value; },
        (error) => { state.depth = depth; fail(); throw error; },
      );
    },

    listTables: () => call({ type: 'listTables' }),
    listColumns: (table) => call({ type: 'listColumns', table }),
    checkIntegrity: () => call({ type: 'checkIntegrity' }),

    defineIndex(sql) {
      call({ type: 'defineIndex', sql: String(sql ?? '') });
    },

    findCheckConstraint: (table, column) => call({ type: 'findCheckConstraint', table, column }),
    checkConstraintHas: (table, column, values) => call({ type: 'checkConstraintHas', table, column, values }),
    replaceCheckConstraint: (table, column, values) => call({ type: 'replaceCheckConstraint', table, column, values }),
    dropCheckConstraint: (table, name) => call({ type: 'dropCheckConstraint', table, name }),
    addCheckConstraint: (table, column, values) => call({ type: 'addCheckConstraint', table, column, values }),
    replaceTable: (table, ddl, columns = null, expressions = {}) => call({
      type: 'replaceTable', table, ddl, columns, expressions,
    }),
    dropTable: (table) => call({ type: 'dropTable', table }),

    /** 关闭：通知工作线程收尾，然后终止它（同步签名，与 SQLite 一致）。 */
    close() {
      if (closed) return;
      closed = true;
      try {
        call({ type: 'shutdown' });
      } catch {
        // 工作线程可能已经退出
      }
      worker.terminate().catch(() => undefined);
    },
  };

  facade.dialect = facade;
  return facade;
}