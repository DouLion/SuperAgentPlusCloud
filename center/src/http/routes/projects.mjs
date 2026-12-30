// Center HTTP 路由：项目（T7 归置；P3 §3 增加 PATCH；项目清单支持新建/可见性/归档/删除）。
//
// GET    /sap-cloud/api/projects        列表：按可见性过滤，并补当前主体的 is_member / is_owner
// POST   /sap-cloud/api/projects        新建：不要求高权限，创建者自动成为 owner
// PATCH  /sap-cloud/api/projects/:id    改 SLA / 容量 / 名称 / 可见性 / 归属 / 状态（含归档）
// DELETE /sap-cloud/api/projects/:id    删除：仅 admin 或项目 owner，且项目不能有业务记录
// 错误码：PROJECT_NOT_FOUND（404）、PROJECT_SLA_INVALID（400）、PROJECT_NOT_EMPTY（409）、
//         PROJECT_ROLE_REQUIRED（403）、PROJECT_FIELD_READONLY（400）。
// 路由注册由主 Agent 在 center/src/http/server.mjs 统一完成。

import {
  createProject, deleteProject, getProject, getRoleCapacities, listProjects,
  memberRolesByProject, updateProject, updateRoleCapacities,
} from '../../db/projects.mjs';
import { codedError } from '../../db/json.mjs';
import { assertCan, bearerToken, resolveRequestActor } from '../../auth/policy.mjs';

/** 列表要透出的查询参数。 */
const LIST_QUERY_KEYS = ['status', 'visibility', 'owner_kind', 'include_system'];

/** PATCH 允许写入的字段（snake_case 与 camelCase 都收）。 */
const PATCH_FIELDS = new Set([
  'review_sla_hours', 'reviewSlaHours',
  'assignment_sla_hours', 'assignmentSlaHours',
  'workload_capacity', 'workloadCapacity',
  'role_capacities', 'roleCapacities',
  'name', 'purpose', 'scope_summary', 'scopeSummary', 'policy_ref', 'policyRef',
  'status', 'visibility',
  'owner_kind', 'ownerKind',
]);

/** 解析请求主体；带 token 但解析失败（已撤销/过期）时直接 401，不降级成匿名。 */
function requireResolved(req, db) {
  const resolved = resolveRequestActor(db, req);
  if (bearerToken(req) && !resolved) {
    throw codedError('AUTH_INVALID', '凭据无效、已撤销或已过期', 401);
  }
  return resolved;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/projects',
    handler: async ({ url, db, req }) => {
      const query = {};
      for (const key of LIST_QUERY_KEYS) {
        const value = url.searchParams.get(key);
        if (value) query[key] = value;
      }
      const resolved = requireResolved(req, db);
      const viewer = resolved?.actor?.actor_id ?? null;
      // 管理员对任何项目都有处置权；is_owner 一并置真，前端才显示「废弃 / 删除」入口。
      const isAdmin = Boolean(resolved?.actor?.is_admin);
      if (viewer) query.viewer_actor_id = viewer;

      const projects = await listProjects(db, query);
      if (!viewer) {
        return projects.map((project) => ({
          ...project, is_member: false, is_owner: false, roles: [],
        }));
      }
      const rolesByProject = await memberRolesByProject(
        db,
        viewer,
        projects.map((project) => project.project_id),
      );
      return projects.map((project) => {
        const roles = rolesByProject.get(project.project_id) ?? [];
        return {
          ...project,
          is_member: roles.length > 0,
          is_owner: isAdmin || roles.includes('owner'),
          roles,
        };
      });
    },
  },
  {
    method: 'POST',
    pattern: '/projects',
    handler: async ({ body, db, req }) => {
      // 建项目不设权限门槛：任何人（人员或已委派 Agent）都能建，
      // 创建者由 createProject 自动写成项目 owner。王城研究性项目也应该能就地建起来。
      const resolved = requireResolved(req, db);
      const actorId = resolved?.actor?.actor_id ?? null;
      const payload = body ?? {};
      const project = await createProject(db, {
        ...payload,
        created_by: actorId ?? payload.created_by ?? null,
        owner_actor_id: actorId ?? payload.owner_actor_id ?? null,
      });
      return { status: 201, body: project };
    },
  },
  {
    method: 'GET',
    pattern: '/projects/:id',
    handler: async ({ params, db, req }) => {
      const project = await getProject(db, params.id);
      if (!project) {
        return { status: 404, body: { ok: false, code: 'PROJECT_NOT_FOUND', error: `项目不存在：${params.id}` } };
      }
      // 不公开项目只对成员可见。
      if (project.visibility === 'private') {
        const resolved = requireResolved(req, db);
        const viewer = resolved?.actor?.actor_id ?? null;
        const roles = (await memberRolesByProject(db, viewer, [params.id])).get(params.id) ?? [];
        if (!resolved?.actor?.is_admin && roles.length === 0) {
          return {
            status: 404,
            body: { ok: false, code: 'PROJECT_NOT_FOUND', error: `项目不存在：${params.id}` },
          };
        }
        return {
          ...project,
          is_member: roles.length > 0,
          is_owner: Boolean(resolved?.actor?.is_admin) || roles.includes('owner'),
          roles,
        };
      }
      return project;
    },
  },
  {
    method: 'PATCH',
    pattern: '/projects/:id',
    handler: async ({ params, body, db, req }) => {
      const payload = body ?? {};
      const extra = Object.keys(payload).filter((key) => !PATCH_FIELDS.has(key));
      if (extra.length > 0) {
        return {
          status: 400,
          body: {
            ok: false,
            code: 'PROJECT_FIELD_READONLY',
            error: `只允许修改 SLA / 容量 / 名称 / 用途 / 可见性 / 归属 / 状态：${extra.join(', ')}`,
          },
        };
      }

      // 改项目配置是「人决策」：agent 一律拒绝；项目侧还要求 owner 角色。
      // 无 token 的 legacy 请求按兼容期放行（与 assertProjectMember 的匿名处理一致）。
      const auth = assertCan(db, req, 'project.update', { project_id: params.id });
      const actorId = auth.actor?.actor_id ?? null;
      if (auth.actor && !auth.actor.is_admin) {
        const roles = memberRolesByProject(db, actorId, [params.id]).get(params.id) ?? [];
        if (!roles.includes('owner')) {
          throw codedError(
            'PROJECT_ROLE_REQUIRED',
            `修改项目需要 ${params.id} 的 owner 角色，当前主体没有`,
            403,
          );
        }
      }

      // 只传本次请求显式给出的字段；否则只改可见性会把 SLA 重置成默认。
      const patch = { actor: actorId ?? auth.actor?.display_name ?? 'system' };
      const copyField = (snake, camelName) => {
        if (Object.hasOwn(payload, snake)) patch[snake] = payload[snake];
        else if (Object.hasOwn(payload, camelName)) patch[snake] = payload[camelName];
      };
      copyField('review_sla_hours', 'reviewSlaHours');
      copyField('assignment_sla_hours', 'assignmentSlaHours');
      copyField('workload_capacity', 'workloadCapacity');
      copyField('scope_summary', 'scopeSummary');
      copyField('policy_ref', 'policyRef');
      for (const field of ['name', 'purpose', 'status', 'visibility', 'owner_kind']) {
        if (Object.hasOwn(payload, field)) patch[field] = payload[field];
      }
      if (Object.hasOwn(payload, 'ownerKind')) patch.owner_kind = payload.ownerKind;

      const project = await updateProject(db, params.id, patch);
      const roleCapacities = payload.role_capacities ?? payload.roleCapacities;
      const capacities = roleCapacities === undefined
        ? await getRoleCapacities(db, params.id)
        : await updateRoleCapacities(db, params.id, roleCapacities, patch.actor);
      return {
        ...project,
        sla_effective_hours: project.review_sla_hours ?? 24,
        sla_source: project.review_sla_hours ? 'project' : 'default',
        assignment_sla_effective_hours: project.assignment_sla_hours ?? 24,
        assignment_sla_source: project.assignment_sla_hours ? 'project' : 'default',
        workload_capacity_effective: project.workload_capacity ?? 5,
        workload_capacity_source: project.workload_capacity ? 'project' : 'default',
        role_capacities: capacities,
      };
    },
  },
  {
    method: 'DELETE',
    pattern: '/projects/:id',
    handler: async ({ params, body, db, req, url }) => {
      const auth = assertCan(db, req, 'project.update', { project_id: params.id });
      const actorId = auth.actor?.actor_id ?? null;
      // 删除比改配置更重：只有管理员或项目 owner 能做。
      if (auth.actor && !auth.actor.is_admin) {
        const roles = memberRolesByProject(db, actorId, [params.id]).get(params.id) ?? [];
        if (!roles.includes('owner')) {
          throw codedError(
            'PROJECT_ROLE_REQUIRED',
            `删除项目需要 ${params.id} 的 owner 角色，当前主体没有`,
            403,
          );
        }
      }

      // force：连带清掉项目里的需求、任务、主干条目及其决定与评审（不可恢复）。
      // 必须在 query 或 body 里原样回填项目名称，避免误点一下就把历史删了。
      const payload = body ?? {};
      const force = ['1', 'true'].includes(url.searchParams.get('force'))
        || payload.force === true || payload.force === '1';
      if (force) {
        const existing = getProject(db, params.id);
        if (!existing) {
          throw codedError('PROJECT_NOT_FOUND', `项目不存在：${params.id}`, 404);
        }
        const confirmName = String(
          url.searchParams.get('confirm') ?? payload.confirm ?? '',
        ).trim();
        if (confirmName !== existing.name) {
          throw codedError(
            'PROJECT_DELETE_CONFIRM_REQUIRED',
            `连带删除需要回填项目名称「${existing.name}」，请填写后重试`,
            400,
          );
        }
      }

      return deleteProject(db, params.id, actorId ?? 'system', { force });
    },
  },
];
