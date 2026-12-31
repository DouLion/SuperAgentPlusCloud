// 测试进程的默认配置。
//
// 配置已经搬进数据库（settings 表），环境变量只剩 SAP_CENTER_PORT / HOST / DB 三个。
// 所以测试不再改 process.env，而是改这里这份内存配置——config.mjs 通过
// setSettingsProvider 读它，和线上读数据库是同一条路径。
import { setSettingsProvider } from '../../center/src/config.mjs';

// SQLite 方言已下线，全量测试跑在真实 PostgreSQL 上：
// openStoreAsync 收到 os.tmpdir() 下的路径时，会把它映射成该库里的隔离 schema。
// 想连别的库：$env:SAP_TEST_PG_URL = "postgres://…"；想复用现成的库，直接改这个默认值。
process.env.SAP_TEST_PG_URL ??= 'postgres://sap:sap@127.0.0.1:5433/sap_test';
// 测试默认不连外部 embedding 服务：向量是增强，服务不可用时应降级为「无向量」而非等待超时。
process.env.SAP_EMBEDDING_BASE_URL ??= '';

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