// Inbox 路由（P0 §3.2 / P0-spec §4.2；P2 §5 F26 透传 project_id）：
// GET /sap-cloud/api/inbox?actor_id=&project_id=all|prj_x&unread=&limit=&offset=
// 通知 + 待评审 + 待检查影响，一个入口。
// 错误码：INBOX_ACTOR_REQUIRED（400）、ACTOR_NOT_FOUND / PROJECT_NOT_FOUND（404）、ACTOR_INACTIVE（403）。

import { buildInbox } from '../../db/inbox.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/inbox',
    handler: ({ url, db }) => {
      const query = {};
      for (const key of ['actor_id', 'project_id', 'unread', 'limit', 'offset']) {
        const value = url.searchParams.get(key);
        if (value !== null && value !== '') query[key] = value;
      }
      return buildInbox(db, query);
    },
  },
];
