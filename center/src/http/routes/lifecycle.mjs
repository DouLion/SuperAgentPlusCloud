// P15 生命周期路由：立项 / 发布 / 故障。

import {
  buildOpsOverview,
  createIncident,
  createRelease,
  getIncident,
  getInitiation,
  listIncidents,
  listReleases,
  saveInitiation,
  updateIncident,
  updateReleaseStatus,
} from '../../db/lifecycle.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/projects/:id/initiation',
    handler: ({ params, db }) => getInitiation(db, params.id),
  },
  {
    method: 'PUT',
    pattern: '/projects/:id/initiation',
    handler: ({ params, body, db }) => saveInitiation(db, { ...body, project_id: params.id }),
  },
  {
    method: 'GET',
    pattern: '/projects/:id/releases',
    handler: ({ params, db }) => listReleases(db, params.id),
  },
  {
    method: 'POST',
    pattern: '/projects/:id/releases',
    handler: ({ params, body, db }) => ({ status: 201, body: createRelease(db, { ...body, project_id: params.id }) }),
  },
  {
    method: 'PATCH',
    pattern: '/releases/:releaseId',
    handler: ({ params, body, db }) => updateReleaseStatus(db, params.releaseId, body ?? {}),
  },
  {
    method: 'GET',
    pattern: '/incidents',
    handler: ({ url, db }) => listIncidents(db, Object.fromEntries(url.searchParams)),
  },
  {
    method: 'POST',
    pattern: '/incidents',
    handler: ({ body, db }) => ({ status: 201, body: createIncident(db, body ?? {}) }),
  },
  {
    method: 'GET',
    pattern: '/incidents/:incidentId',
    handler: ({ params, db }) => {
      const incident = getIncident(db, params.incidentId);
      if (!incident) {
        return {
          status: 404,
          body: { ok: false, code: 'INCIDENT_NOT_FOUND', error: `故障不存在：${params.incidentId}` },
        };
      }
      return incident;
    },
  },
  {
    method: 'PATCH',
    pattern: '/incidents/:incidentId',
    handler: ({ params, body, db }) => updateIncident(db, params.incidentId, body ?? {}),
  },
  {
    method: 'GET',
    pattern: '/projects/:id/ops',
    handler: ({ params, db }) => buildOpsOverview(db, { project_id: params.id }),
  },
];
