// L6 项目经验的 HTTP 路由。
//
// 跟业务记录（需求/任务）分开：这一层存的是「怎么摸清楚的」，
// 不是「现在是什么」。老项目接入 SAP 时，它的踩坑经验也走这里。
import {
  createExperience,
  deleteExperience,
  getExperience,
  listExperiences,
  searchExperiences,
  updateExperience,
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
];
