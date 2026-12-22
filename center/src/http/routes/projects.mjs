// Center HTTP 路由：项目（T7 归置；P3 §3 增加 PATCH）。
// PATCH /sap-cloud/api/projects/:id：更新 review_sla_hours（整数 1–720，null 恢复默认 24）
//   与可选 name / purpose / scope_summary / policy_ref；返回完整 project 行。
// 错误码：PROJECT_NOT_FOUND（404）、PROJECT_SLA_INVALID（400）。
// 路由注册由主 Agent 在 center/src/http/server.mjs 统一完成。

import {
  createProject, getProject, getRoleCapacities, listProjects, updateProject, updateRoleCapacities,
} from '../../db/projects.mjs';
import { assertCan, assertProjectRole } from '../../auth/policy.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/projects',
    handler: ({ url, db }) => {
      const status = url.searchParams.get('status');
      return listProjects(db, status ? { status } : {});
    },
  },
  {
    method: 'POST',
    pattern: '/projects',
    handler: ({ body, db }) => ({ status: 201, body: createProject(db, body) }),
  },
  {
    method: 'GET',
    pattern: '/projects/:id',
    handler: ({ params, db }) => {
      const project = getProject(db, params.id);
      if (!project) {
        return { status: 404, body: { ok: false, code: 'PROJECT_NOT_FOUND', error: `项目不存在：${params.id}` } };
      }
      return project;
    },
  },
  {
    method: 'PATCH',
    pattern: '/projects/:id',
    handler: ({ params, body, db, req }) => {
      const payload = body ?? {};
      const allowed = new Set([
        'review_sla_hours', 'reviewSlaHours',
        'assignment_sla_hours', 'assignmentSlaHours',
        'workload_capacity', 'workloadCapacity',
        'role_capacities', 'roleCapacities',
      ]);
      const extra = Object.keys(payload).filter((key) => !allowed.has(key));
      if (extra.length > 0) {
        return {
          status: 400,
          body: {
            ok: false,
            code: 'PROJECT_FIELD_READONLY',
            error: `只允许修改 review_sla_hours / assignment_sla_hours / workload_capacity / role_capacities：${extra.join(', ')}`,
          },
        };
      }
      const auth = assertCan(db, req, 'project.update', { project_id: params.id });
      assertProjectRole(db, auth, 'project.update', { project_id: params.id });
      // 只传本次请求显式给出的字段；否则只改容量会把两个 SLA 重置为默认。
      const patch = { actor: auth.actor?.actor_id ?? auth.actor?.display_name ?? 'system' };
      const copyField = (snake, camelName) => {
        if (Object.hasOwn(payload, snake)) patch[snake] = payload[snake];
        else if (Object.hasOwn(payload, camelName)) patch[snake] = payload[camelName];
      };
      copyField('review_sla_hours', 'reviewSlaHours');
      copyField('assignment_sla_hours', 'assignmentSlaHours');
      copyField('workload_capacity', 'workloadCapacity');
      const project = updateProject(db, params.id, patch);
      const roleCapacities = payload.role_capacities ?? payload.roleCapacities;
      const capacities = roleCapacities === undefined
        ? getRoleCapacities(db, params.id)
        : updateRoleCapacities(
          db,
          params.id,
          roleCapacities,
          auth.actor?.actor_id ?? auth.actor?.display_name ?? 'system',
        );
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
];
