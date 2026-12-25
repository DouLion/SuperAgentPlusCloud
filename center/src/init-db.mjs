// 初始化 Center 数据库：执行迁移并打印数据库信息。
// 用法：
//   node src/init-db.mjs
//   SAP_CENTER_DB=postgres://user:pass@host:5432/dbname node src/init-db.mjs
//   SAP_CENTER_DB=mysql://user:pass@host:3306/dbname node src/init-db.mjs

import { openStoreAsync } from './store.mjs';
import { config } from './config.mjs';

const db = await openStoreAsync(config.db);
const tables = await db.listTables();

console.log(`Center 数据库已就绪：${db.type} ${db.type === 'sqlite' ? db.path : db.database ?? ''}`);
console.log(`已创建/确认 ${tables.length} 张表。`);
if (db.migrationLog?.length) {
  for (const line of db.migrationLog) console.log(`迁移：${line}`);
}

await db.close();