// 开工包（bootstrap）：一次返回客户端开工所需的最小上下文。
// 依据 docs/04_客户端接入契约.md §4.1：
//   GET /bootstrap?project_id=<prj_…>&actor_id=<act_…>&limit=<≤20>
// 返回 project / me / tasks / inbox / conventions，每个分区都有截断标记。
// 为什么单独开一个接口：客户端开工要读五处数据，逐个查会发五次请求，
// 而且拼装逻辑会散落到每个宿主。这里收口成一次。

import { getProject } from '../../db/projects.mjs';
import { describeIdentity } from '../../db/actors.mjs';
import { listTasks } from '../../db/tasks.mjs';
import { buildInbox } from '../../db/inbox.mjs';
import { listConventionPacks } from '../../db/conventions.mjs';
import { capabilitiesFor, resolveRequestActor } from '../../auth/policy.mjs';

const MAX_LIMIT = 20;

/** 读正整数，非法或缺失用默认值。 */
function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/bootstrap',
    handler: ({ url, db, req }) => {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) {
        return { status: 400, body: { ok: false, code: 'INVALID_ARGUMENT', error: '缺少必填参数：project_id' } };
      }
      const project = getProject(db, projectId);
      if (!project) {
        return { status: 404, body: { ok: false, code: 'PROJECT_NOT_FOUND', error: `项目不存在：${projectId}` } };
      }

      const limit = Math.min(positiveInt(url.searchParams.get('limit'), MAX_LIMIT), MAX_LIMIT);
      const resolved = resolveRequestActor(db, req);
      const actorId = resolved?.actor?.actor_id ?? (url.searchParams.get('actor_id') || null);

      // 身份：优先令牌解析；拿不到时按显式 actor_id 给一份不含能力的身份，便于调试。
      let me = null;
      if (resolved?.actor) {
        const identity = describeIdentity(db, resolved.actor.actor_id, resolved.credential);
        me = identity ? { ...identity, capabilities: capabilitiesFor(db, resolved.actor) } : null;
      } else if (actorId) {
        const identity = describeIdentity(db, actorId);
        // 调试路径：没有令牌时也给能力清单，避免客户端误以为"这个人不能写"。
        me = identity ? { ...identity, capabilities: capabilitiesFor(db, identity.actor) } : null;
      }

      // 任务：有主体就取"派给我的"，没有就取项目里的开放任务。
      // 分页口径是 page/page_size（见 db/pagination.mjs）：给了才返回 { items, total }。
      const taskQuery = { project_id: projectId, page: 1, page_size: limit };
      if (actorId) taskQuery.assignee_id = actorId;
      const tasks = listTasks(db, taskQuery);

      // 收件箱：没有主体时跳过（匿名没有待办）。
      let inbox = null;
      if (actorId) {
        inbox = buildInbox(db, { actor_id: actorId, project_id: projectId, limit });
      }

      // 生效约定：只取 active，且按条数截断。
      const allConventions = listConventionPacks(db, { project_id: projectId, status: 'active' });
      const conventions = allConventions.slice(0, limit);

      return {
        status: 200,
        body: {
          project,
          me,
          tasks,
          inbox,
          conventions,
          limit,
          truncated: {
            tasks: Array.isArray(tasks?.items) ? tasks.items.length >= limit : false,
            conventions: allConventions.length > conventions.length,
          },
        },
      };
    },
  },
];
