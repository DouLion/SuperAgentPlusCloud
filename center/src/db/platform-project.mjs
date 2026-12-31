// 平台资产归属：平台侧（scope=platform / team / industry）的资产需要一个项目作为归属，
// 因为 events.project_id 是 NOT NULL 外键，而且「谁维护这份资产」也确实要有落点。
//
// 设计：
//   · 平台资产默认挂在系统项目 prj_platform 上；
//   · 系统项目由迁移自动建，projects.is_system = 1，列表接口默认不展示；
//   · 平台资产仍然可以显式指定 project_id（表示「由哪个项目发起/维护」）。
//
// 这样平台侧资产既满足了外键，又不会污染项目列表。

import { nowIso } from './json.mjs';

/** 平台资产的系统项目 ID。 */
export const PLATFORM_PROJECT_ID = 'prj_platform';
/** 平台资产系统项目名。 */
export const PLATFORM_PROJECT_NAME = '平台资产';

/**
 * 跨项目只读的 scope 范围（平台 / 团队 / 行业级资产）。
 *
 * project_id 只是归属（谁维护、记账落在哪），可见性由 scope 决定：
 * 列表与检索传 project_id 时，除本项目记录外还要并入这些共享记录。
 * L4 领域知识（只有 project/team/industry 三档）用 domain-knowledge.mjs 里的同义常量。
 * 依据 dmem_ec91c2f9bb6342ea87078edf5c8db676。
 */
export const SHARED_ASSET_SCOPE_FILTER = "scope IN ('platform', 'team', 'industry')";

/**
 * 确保平台系统项目存在。迁移时调用一次。
 * @param {object} db
 */
export function ensurePlatformProject(db) {
  const existing = db.prepare('SELECT project_id FROM projects WHERE project_id = ?')
    .get(PLATFORM_PROJECT_ID);
  if (existing) return PLATFORM_PROJECT_ID;
  const now = nowIso();
  db.prepare(`INSERT INTO projects (
    project_id, name, purpose, status, project_kind, created_at, created_by
  ) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    PLATFORM_PROJECT_ID,
    PLATFORM_PROJECT_NAME,
    '承载平台侧共享资产：国家与行业规范、通用工具经验、平台约定、跨项目文档与数据登记。',
    'active', 'system', now, 'system',
  );
  return PLATFORM_PROJECT_ID;
}

/**
 * 解析资产的归属项目。
 * @param {object} db
 * @param {{scope: string, project_id?: string|null}} input
 * @returns {string} 最终写入的 project_id
 */
export function resolveAssetProjectId(db, input) {
  const explicit = input.project_id ?? null;
  if (explicit) return String(explicit);
  // 平台/团队/行业级资产：默认挂到系统项目
  ensurePlatformProject(db);
  return PLATFORM_PROJECT_ID;
}
