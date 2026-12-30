// L6 项目经验的 HTTP 路由。
//
// 跟业务记录（需求/任务）分开：这一层存的是「怎么摸清楚的」，
// 不是「现在是什么」。老项目接入 SAP 时，它的踩坑经验也走这里。
import {
  createExperience,
  deleteExperience,
  getExperience,
  listExperiences,
  listStaleExperiences,
  searchExperiences,
  updateExperience,
  verifyExperience,
} from '../../db/experiences.mjs';

export const experienceRoutes = [
  {
    method: 'GET',
    pattern: '/experiences',
    handler: ({ db, url }) => {
      const q = url.searchParams;
      if (q.get('q')) {
        return { status: 200, body: { items: searchExperiences(db, { q: q.get('q'), project_id: q.get('project_id'), limit: q.get('limit') }) } };
      }
      return {
        status: 200,
        body: {
          items: listExperiences(db, {
            project_id: q.get('project_id'),
            scope: q.get('scope'),
            category: q.get('category'),
            status: q.get('status'),
            tag: q.get('tag'),
            limit: q.get('limit'),
          }),
        },
      };
    },
  },
  {
    method: 'POST',
    pattern: '/experiences',
    handler: ({ db, body }) => ({ status: 201, body: createExperience(db, body ?? {}) }),
  },
  {
    method: 'GET',
    pattern: '/experiences/:id',
    handler: ({ db, params }) => ({ status: 200, body: getExperience(db, params.id) }),
  },
  {
    method: 'PATCH',
    pattern: '/experiences/:id',
    handler: ({ db, params, body }) => ({ status: 200, body: updateExperience(db, params.id, body ?? {}) }),
  },
  {
    method: 'DELETE',
    pattern: '/experiences/:id',
    handler: ({ db, params }) => ({ status: 200, body: deleteExperience(db, params.id) }),
  },
  {
    // 确认这条经验还有效：刷新计时，不再算 stale。
    method: 'POST',
    pattern: '/experiences/:id/verify',
    handler: ({ db, params }) => ({ status: 200, body: verifyExperience(db, params.id) }),
  },
  {
    // 列出所有「可能过时」的经验，供人复核。
    method: 'GET',
    pattern: '/experiences-stale',
    handler: ({ db, url }) => ({
      status: 200,
      body: {
        items: listStaleExperiences(db, {
          project_id: url.searchParams.get('project_id'),
          limit: url.searchParams.get('limit'),
        }),
      },
    }),
  },
];
