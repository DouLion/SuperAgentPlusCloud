// 测试进程的默认配置。
//
// 配置已经搬进数据库（settings 表），环境变量只剩 SAP_CENTER_PORT / HOST / DB 三个。
// 所以测试不再改 process.env，而是改这里这份内存配置——config.mjs 通过
// setSettingsProvider 读它，和线上读数据库是同一条路径。
import { setSettingsProvider } from '../../center/src/config.mjs';

// 测试可以跑在真实 PostgreSQL 上（`npm run test:pg`）：SQLite 全绿不代表 PG 正确，
// 方言转换、布尔类型、CHECK 约束命名这几处都只在真实 PG 上暴露过问题
// （见 docs/数据库适配层.md §4、§6）。设了 SAP_TEST_PG_URL 时，openStoreAsync 收到
// os.tmpdir() 下的路径会映射成该库里的隔离 schema。
// 默认不设：`npm test` 走本地 SQLite 临时库（约 1 分钟），PG 全量要十几分钟，不适合日常跑。
// 想强制回退 SQLite：SAP_TEST_PG_URL=""。

/** 测试用的配置对象；测试直接改它，改完立即生效。 */
export const testSettings = {
  'llm.base_url': '',
  'llm.api_key': '',
  'llm.model': 'deepseek-chat',
  'llm.timeout_ms': 30000,
  // 角色门禁默认关闭，避免与「成员/权限」无关的测试互相干扰。
  // 需要验证门禁的测试在自己的 before 里显式打开。
  'security.auth_mode': 'optional',
  'security.role_enforcement': 'off',
  'mcp.secret': '',
  'web_dist': '',
};

setSettingsProvider(() => ({ ...testSettings }));

/** 临时改一组配置，跑完自动还原。 */
export function withSettings(overrides, fn) {
  const previous = { ...testSettings };
  Object.assign(testSettings, overrides);
  try {
    return fn();
  } finally {
    for (const key of Object.keys(testSettings)) delete testSettings[key];
    Object.assign(testSettings, previous);
  }
}