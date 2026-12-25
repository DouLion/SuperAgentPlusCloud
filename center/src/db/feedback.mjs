// Center 真实使用反馈存储（P5 §2/§3）。
// 反馈是 Center 业务记录，不是公共记忆；不写入 EntireContext。
// 事件复用 events 表，object_type='feedback'。

import { appendEvent, listEvents } from './events.mjs';
import { getActor } from './actors.mjs';
import { getProject } from './projects.mjs';
import { createRequirement, getRequirement } from './requirements.mjs';
import { getTask } from './tasks.mjs';
import { paginate } from './pagination.mjs';
import {
  codedError,
  decodeJson,
  jsonField,
  newId,
  nowIso,
  pick,
} from './json.mjs';

/** 反馈类型：与需求类型不同，反馈面向真实使用。 */
export const FEEDBACK_KINDS = ['bug', 'feature', 'improvement', 'question', 'praise'];
/** 反馈状态机（UI 建议 new → triaged → accepted/rejected/duplicate → implemented → closed）。 */
export const FEEDBACK_STATUSES = [
  'new',
  'triaged',
  'accepted',
  'rejected',
  'duplicate',
  'implemented',
  'closed',
];
/** 反馈严重度。 */
export const FEEDBACK_SEVERITIES = ['low', 'normal', 'high', 'critical'];
/** 反馈来源。 */
export const FEEDBACK_SOURCES = ['web', 'cli', 'mcp', 'api'];

/** 反馈类型 → 需求类型（转需求时的默认映射）。 */
export const FEEDBACK_KIND_TO_REQUIREMENT = {
  // P13：需求类型简化为 issue / improvement / change。
  bug: 'issue',
  feature: 'improvement',
  improvement: 'improvement',
  question: 'issue',
  praise: 'improvement',
};

/** 需求类型（P13 起为 3 种；旧值由 normalizeRequirementKind 映射）。 */
const REQUIREMENT_KINDS = ['issue', 'improvement', 'change'];

const INSERT_FEEDBACK = `INSERT INTO feedback_items (
  feedback_id, project_id, actor_id, kind, title, body, expected, actual, steps,
  page_url, browser, app_version, severity, status, source, tags, attachments,
  linked_requirement_id, linked_task_id, resolution_note, triaged_by, triaged_at,
  created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

const MAX_TITLE = 200;
const MAX_BODY = 8000;
const MAX_STEPS = 4000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_OFFSET = 1000;
const DEFAULT_DAYS = 14;
const MAX_DAYS = 90;
const MAX_BY_PAGE = 20;

function parseFeedback(row) {
  if (!row) return null;
  return {
    ...row,
    tags: decodeJson(row.tags, []),
    attachments: decodeJson(row.attachments, []),
  };
}

/** 校验枚举值；非法时抛 400。 */
function assertEnum(value, allowed, code, label) {
  if (!allowed.includes(value)) {
    throw codedError(code, `非法的反馈${label}：${value}`, 400);
  }
  return value;
}

/** 校验文本长度上限；超出抛 400。 */
function assertMaxLength(value, max, code, label) {
  if (value === undefined || value === null) return value;
  const text = String(value);
  if (text.length > max) {
    throw codedError(code, `反馈${label}超长：${text.length} > ${max}`, 400);
  }
  return text;
}

/** 项目可空；非空必须是存在的项目。 */
function assertOptionalProject(db, projectId) {
  if (projectId === undefined || projectId === null || projectId === '') return null;
  if (!getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }
  return projectId;
}

/** 主体可空；非空必须是存在的主体。 */
function assertOptionalActor(db, actorId) {
  if (actorId === undefined || actorId === null || actorId === '') return null;
  if (!getActor(db, actorId)) {
    throw codedError('ACTOR_NOT_FOUND', `主体不存在：${actorId}`, 404);
  }
  return actorId;
}

/** 主体必填且必须存在（分诊 / 转需求）。 */
function requireActor(db, actorId) {
  if (actorId === undefined || actorId === null || actorId === '') {
    throw codedError('ACTOR_REQUIRED', '缺少必填字段：actor_id', 400);
  }
  return assertOptionalActor(db, actorId);
}

/**
 * 提交反馈。kind / title 必填；project_id / actor_id 可空但非空必须存在。
 * 写事件 feedback.created（仅当带 project_id；events.project_id 非空）。
 * @returns {object} 完整 feedback 行（tags / attachments 已解析）
 */
export function createFeedback(db, input = {}) {
  // 客户端不能伪造 ID / 状态 / 时间 / 分诊字段；这些只由服务端写入。
  const feedbackId = newId('fb');
  const kind = assertEnum(
    pick(input, 'kind'),
    FEEDBACK_KINDS,
    'FEEDBACK_KIND_INVALID',
    '类型',
  );

  const rawTitle = pick(input, 'title');
  if (rawTitle === undefined || rawTitle === null || String(rawTitle).trim() === '') {
    throw codedError('FEEDBACK_TITLE_REQUIRED', '缺少必填字段：title', 400);
  }
  const title = assertMaxLength(rawTitle, MAX_TITLE, 'FEEDBACK_TITLE_INVALID', '标题');

  const body = assertMaxLength(pick(input, 'body'), MAX_BODY, 'FEEDBACK_BODY_INVALID', '描述');
  const steps = assertMaxLength(pick(input, 'steps'), MAX_STEPS, 'FEEDBACK_STEPS_INVALID', '复现步骤');

  const projectId = assertOptionalProject(db, pick(input, 'project_id', 'projectId'));
  const actorId = assertOptionalActor(db, pick(input, 'actor_id', 'actorId'));

  const severity = assertEnum(
    pick(input, 'severity') ?? 'normal',
    FEEDBACK_SEVERITIES,
    'FEEDBACK_SEVERITY_INVALID',
    '严重度',
  );
  const source = assertEnum(
    pick(input, 'source') ?? 'web',
    FEEDBACK_SOURCES,
    'FEEDBACK_SOURCE_INVALID',
    '来源',
  );
  const status = 'new';

  const now = nowIso();
  const tags = pick(input, 'tags') ?? [];
  const attachments = pick(input, 'attachments') ?? [];
  if (!Array.isArray(tags) || tags.length > 10 || tags.some((tag) => typeof tag !== 'string' || tag.length < 1 || tag.length > 40)) {
    throw codedError('FEEDBACK_TAGS_INVALID', 'tags 必须是最多 10 个、每个 1–40 字的字符串数组', 400);
  }
  if (!Array.isArray(attachments) || attachments.length > 10
    || attachments.some((item) => typeof item !== 'string' || item.length > 500)) {
    throw codedError('FEEDBACK_ATTACHMENTS_INVALID', 'attachments 必须是最多 10 个、每个不超过 500 字的字符串数组', 400);
  }

  db.prepare(INSERT_FEEDBACK).run(
    feedbackId,
    projectId,
    actorId,
    kind,
    title,
    body ?? null,
    pick(input, 'expected') ?? null,
    pick(input, 'actual') ?? null,
    steps ?? null,
    pick(input, 'page_url', 'pageUrl') ?? null,
    pick(input, 'browser') ?? null,
    pick(input, 'app_version', 'appVersion') ?? null,
    severity,
    status,
    source,
    jsonField({ tags }, 'tags'),
    jsonField({ attachments }, 'attachments'),
    null,
    null,
    null,
    null,
    null,
    now,
    now,
  );

  // events.project_id 非空；无项目的反馈不写事件（记录本身仍完整保留）。
  if (projectId) {
    appendEvent(db, {
      project_id: projectId,
      object_type: 'feedback',
      object_id: feedbackId,
      event_type: 'feedback.created',
      actor: actorId,
      occurred_at: now,
      reason: title,
      refs: [],
    });
  }

  return getFeedback(db, feedbackId);
}

/** 按 ID 查询反馈行；不存在返回 null。 */
export function getFeedback(db, feedbackId) {
  return parseFeedback(
    db.prepare('SELECT * FROM feedback_items WHERE feedback_id = ?').get(feedbackId),
  );
}

/** 解析 LIMIT / OFFSET；limit 默认 20 最大 50，offset 上限 1000。 */
function normalizePaging(query) {
  // 统一支持 page/page_size：列表页用 el-pagination 传这两个，老的 limit/offset 继续可用。
  const page = Number(pick(query, 'page'));
  const pageSize = Number(pick(query, 'page_size', 'pageSize'));
  let limit = Number(pick(query, 'limit'));
  if (Number.isFinite(page) && page > 0 && Number.isFinite(pageSize) && pageSize > 0) {
    limit = pageSize;
    const offset = (Math.trunc(page) - 1) * Math.trunc(pageSize);
    return { limit: Math.min(Math.trunc(limit), MAX_LIMIT), offset: Math.max(0, offset) };
  }
  if (!Number.isFinite(limit) || limit <= 0) limit = DEFAULT_LIMIT;
  limit = Math.min(Math.trunc(limit), MAX_LIMIT);

  let offset = Number(pick(query, 'offset'));
  if (!Number.isFinite(offset) || offset < 0) offset = 0;
  offset = Math.min(Math.trunc(offset), MAX_OFFSET);

  return { limit, offset };
}

/** 把 LIKE 通配符转义，避免用户输入被当作模式。 */
function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * 构造基础过滤（project/kind/severity/actor/q）。
 * counts 与 items 共用；status 单独处理。prefix 用于 JOIN 后的列别名。
 */
function buildBaseFilters(db, query, prefix = '') {
  const col = (name) => `${prefix}${name}`;
  const clauses = [];
  const params = [];

  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId && projectId !== 'all') {
    if (!getProject(db, projectId)) {
      throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
    }
    clauses.push(`${col('project_id')} = ?`);
    params.push(projectId);
  }

  const kind = pick(query, 'kind');
  if (kind) {
    assertEnum(kind, FEEDBACK_KINDS, 'FEEDBACK_KIND_INVALID', '类型');
    clauses.push(`${col('kind')} = ?`);
    params.push(kind);
  }

  const severity = pick(query, 'severity');
  if (severity) {
    assertEnum(severity, FEEDBACK_SEVERITIES, 'FEEDBACK_SEVERITY_INVALID', '严重度');
    clauses.push(`${col('severity')} = ?`);
    params.push(severity);
  }

  const actorId = pick(query, 'actor_id', 'actorId');
  if (actorId) {
    clauses.push(`${col('actor_id')} = ?`);
    params.push(actorId);
  }

  const q = pick(query, 'q');
  if (q) {
    const needle = `%${escapeLike(q)}%`;
    const like = (name) => `${col(name)} LIKE ? ESCAPE '\\'`;
    clauses.push(
      `(${like('title')} OR ${like('body')} OR ${like('expected')}`
      + ` OR ${like('actual')} OR ${like('steps')})`,
    );
    params.push(needle, needle, needle, needle, needle);
  }

  return { clauses, params };
}

/** 按状态统计条数（含全部状态，缺省补 0）。 */
function countByStatus(db, clauses, params) {
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT status, COUNT(*) AS count FROM feedback_items ${where} GROUP BY status`)
    .all(...params);
  const counts = {};
  for (const status of FEEDBACK_STATUSES) counts[status] = 0;
  let total = 0;
  for (const row of rows) {
    counts[row.status] = row.count;
    total += row.count;
  }
  counts.total = total;
  return counts;
}

/**
 * 列出反馈。project_id 省略或 all = 跨项目；单项目只该项目，项目不存在 404。
 * counts 不受 status 过滤影响，受 project/kind/severity/actor/q 影响。
 * 按 created_at DESC, feedback_id DESC。
 */
export function listFeedback(db, query = {}) {
  const { limit, offset } = normalizePaging(query);
  const { clauses, params } = buildBaseFilters(db, query);

  const status = pick(query, 'status');
  if (status) {
    assertEnum(status, FEEDBACK_STATUSES, 'FEEDBACK_STATUS_INVALID', '状态');
  }

  const counts = countByStatus(db, clauses, params);

  // 列表走 JOIN，过滤列统一加 f. 前缀。
  const { clauses: itemClauses, params: itemParams } = buildBaseFilters(db, query, 'f.');
  if (status) {
    itemClauses.push('f.status = ?');
    itemParams.push(status);
  }
  const where = itemClauses.length > 0 ? `WHERE ${itemClauses.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT f.*, p.name AS project_name, a.display_name AS actor_name
         FROM feedback_items f
         LEFT JOIN projects p ON p.project_id = f.project_id
         LEFT JOIN actors a ON a.actor_id = f.actor_id
         ${where}
        ORDER BY f.created_at DESC, f.feedback_id DESC
        LIMIT ? OFFSET ?`,
    )
    .all(...itemParams, limit, offset);

  const items = rows.map(parseFeedback);
  const filteredTotal = status
    ? Number(db.prepare(`SELECT COUNT(*) AS n FROM feedback_items f ${where}`).get(...itemParams).n)
    : counts.total;

  return {
    total: filteredTotal,
    filtered_total: filteredTotal,
    limit,
    offset,
    has_more: offset + items.length < filteredTotal,
    counts,
    items,
  };
}

/**
 * 反馈详情：完整行 + events + project_name + actor_name + linked_requirement + linked_task。
 * 不存在抛 404。
 */
export function getFeedbackDetail(db, feedbackId) {
  const row = db
    .prepare(
      `SELECT f.*, p.name AS project_name, a.display_name AS actor_name
         FROM feedback_items f
         LEFT JOIN projects p ON p.project_id = f.project_id
         LEFT JOIN actors a ON a.actor_id = f.actor_id
        WHERE f.feedback_id = ?`,
    )
    .get(feedbackId);
  if (!row) {
    throw codedError('FEEDBACK_NOT_FOUND', `反馈不存在：${feedbackId}`, 404);
  }

  const feedback = parseFeedback(row);
  return {
    ...feedback,
    events: listEvents(db, { object_type: 'feedback', object_id: feedbackId }),
    linked_requirement: feedback.linked_requirement_id
      ? getRequirement(db, feedback.linked_requirement_id)
      : null,
    linked_task: feedback.linked_task_id ? getTask(db, feedback.linked_task_id) : null,
  };
}

const FEEDBACK_PATCH_FIELDS = [
  ['resolution_note', 'resolutionNote'],
  ['linked_requirement_id', 'linkedRequirementId'],
  ['linked_task_id', 'linkedTaskId'],
];

/**
 * 分诊反馈。status / severity 必须是合法枚举；actor_id 必填且必须存在。
 * 写事件 feedback.updated；返回完整行。
 */
export function updateFeedback(db, feedbackId, patch = {}) {
  const existing = getFeedback(db, feedbackId);
  if (!existing) {
    throw codedError('FEEDBACK_NOT_FOUND', `反馈不存在：${feedbackId}`, 404);
  }

  const actorId = requireActor(db, pick(patch, 'actor_id', 'actorId'));

  const sets = [];
  const params = [];
  const changes = [];

  const status = pick(patch, 'status');
  if (status !== undefined) {
    assertEnum(status, FEEDBACK_STATUSES, 'FEEDBACK_STATUS_INVALID', '状态');
    sets.push('status = ?');
    params.push(status);
    changes.push(`status=${status}`);
  }

  const severity = pick(patch, 'severity');
  if (severity !== undefined) {
    assertEnum(severity, FEEDBACK_SEVERITIES, 'FEEDBACK_SEVERITY_INVALID', '严重度');
    sets.push('severity = ?');
    params.push(severity);
    changes.push(`severity=${severity}`);
  }

  for (const [column, camelKey] of FEEDBACK_PATCH_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(patch, column)
      && !Object.prototype.hasOwnProperty.call(patch, camelKey)) continue;
    const value = pick(patch, column, camelKey) ?? null;
    if (column === 'linked_requirement_id' && value) {
      const requirement = getRequirement(db, value);
      if (!requirement || (existing.project_id && requirement.project_id !== existing.project_id)) {
        throw codedError('FEEDBACK_LINK_INVALID', `关联需求不存在或不属于同一项目：${value}`, 400);
      }
    }
    if (column === 'linked_task_id' && value) {
      const task = getTask(db, value);
      if (!task || (existing.project_id && task.project_id !== existing.project_id)) {
        throw codedError('FEEDBACK_LINK_INVALID', `关联任务不存在或不属于同一项目：${value}`, 400);
      }
    }
    sets.push(`${column} = ?`);
    params.push(value);
    changes.push(`${column}=${value === null ? 'null' : value}`);
  }

  // 分诊动作留痕：记录处理人与处理时间。
  sets.push('triaged_by = ?');
  params.push(actorId);
  sets.push('triaged_at = ?');
  params.push(nowIso());
  changes.push(`triaged_by=${actorId}`);

  const at = nowIso();
  sets.push('updated_at = ?');
  params.push(at);

  db.prepare(`UPDATE feedback_items SET ${sets.join(', ')} WHERE feedback_id = ?`)
    .run(...params, feedbackId);

  appendEvent(db, {
    project_id: existing.project_id,
    object_type: 'feedback',
    object_id: feedbackId,
    event_type: 'feedback.updated',
    actor: actorId,
    occurred_at: at,
    reason: `分诊反馈：${changes.join('；')}`,
    refs: [],
  });

  return getFeedback(db, feedbackId);
}

/**
 * 转需求：创建 Center 需求并回填 linked_requirement_id。
 * project_id 默认取反馈的 project_id，必须存在；kind 默认按反馈类型映射。
 * 更新反馈 status='accepted'（若当前是 new/triaged）。写事件 feedback.converted。
 * @returns {{feedback: object, requirement: object}}
 */
export function convertFeedback(db, feedbackId, input = {}) {
  const feedback = getFeedback(db, feedbackId);
  if (!feedback) {
    throw codedError('FEEDBACK_NOT_FOUND', `反馈不存在：${feedbackId}`, 404);
  }

  const projectId = pick(input, 'project_id', 'projectId') ?? feedback.project_id;
  if (!projectId) {
    throw codedError('PROJECT_REQUIRED', '转需求必须指定 project_id', 400);
  }
  if (!getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }

  const actorId = requireActor(db, pick(input, 'actor_id', 'actorId'));

  if (feedback.linked_requirement_id) {
    const existing = getRequirement(db, feedback.linked_requirement_id);
    if (existing) {
      return { feedback, requirement: existing, deduplicated: true };
    }
  }

  if (['rejected', 'duplicate', 'closed'].includes(feedback.status)) {
    throw codedError('FEEDBACK_CONVERT_FORBIDDEN', `当前状态不能转需求：${feedback.status}`, 409);
  }

  const rawKind = pick(input, 'kind');
  const kind = rawKind === undefined
    ? (FEEDBACK_KIND_TO_REQUIREMENT[feedback.kind] ?? 'issue')
    : assertEnum(rawKind, REQUIREMENT_KINDS, 'REQUIREMENT_KIND_INVALID', '类型');

  const rawText = pick(input, 'raw_text', 'rawText')
    ?? [feedback.title, feedback.body].filter(Boolean).join('\n');

  const requirement = createRequirement(db, {
    project_id: projectId,
    author: actorId,
    source_ref: `feedback:${feedbackId}`,
    raw_text: rawText,
    kind,
    attachments: feedback.attachments,
  });

  const sets = ['linked_requirement_id = ?', 'updated_at = ?'];
  const params = [requirement.requirement_id, nowIso()];
  if (feedback.status === 'new' || feedback.status === 'triaged') {
    sets.splice(1, 0, 'status = ?');
    params.splice(1, 0, 'accepted');
  }

  db.prepare(`UPDATE feedback_items SET ${sets.join(', ')} WHERE feedback_id = ?`)
    .run(...params, feedbackId);

  appendEvent(db, {
    project_id: projectId,
    object_type: 'feedback',
    object_id: feedbackId,
    event_type: 'feedback.converted',
    actor: actorId,
    occurred_at: nowIso(),
    reason: `转为需求：${requirement.requirement_id}`,
    refs: [requirement.requirement_id],
  });

  return { feedback: getFeedback(db, feedbackId), requirement };
}

/** 生成 days 天的日期数组（含今天），格式 YYYY-MM-DD。 */
function trendDates(days) {
  const dates = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const day = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    dates.push(day.toISOString().slice(0, 10));
  }
  return dates;
}

/**
 * 反馈统计（只读，不写事件）。days 默认 14 最大 90；by_page 最多 20 条按 count 降序。
 */
export function feedbackStats(db, query = {}) {
  const projectId = pick(query, 'project_id', 'projectId');
  const clauses = [];
  const params = [];
  if (projectId && projectId !== 'all') {
    if (!getProject(db, projectId)) {
      throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
    }
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  let days = Number(pick(query, 'days'));
  if (!Number.isFinite(days) || days <= 0) days = DEFAULT_DAYS;
  days = Math.min(Math.trunc(days), MAX_DAYS);

  const groupCount = (column, allowed) => {
    const rows = db
      // 别名不用 key：key 是 MySQL 保留字，AS key 会直接报语法错误。
      .prepare(`SELECT ${column} AS bucket, COUNT(*) AS count FROM feedback_items ${where} GROUP BY ${column}`)
      .all(...params);
    const result = {};
    for (const key of allowed) result[key] = 0;
    for (const row of rows) result[row.bucket] = row.count;
    return result;
  };

  const byPageRows = db
    .prepare(
      `SELECT page_url AS page_url, COUNT(*) AS count FROM feedback_items
        ${where} ${clauses.length > 0 ? 'AND' : 'WHERE'} page_url IS NOT NULL AND page_url <> ''
        GROUP BY page_url ORDER BY count DESC, page_url ASC LIMIT ?`,
    )
    .all(...params, MAX_BY_PAGE);

  const dates = trendDates(days);
  const since = `${dates[0]}T00:00:00.000Z`;
  const trendRows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM feedback_items
        ${where} ${clauses.length > 0 ? 'AND' : 'WHERE'} created_at >= ?
        GROUP BY day`,
    )
    .all(...params, since);
  const trendMap = new Map(trendRows.map((row) => [row.day, row.count]));
  const trend = dates.map((date) => ({ date, count: trendMap.get(date) ?? 0 }));

  return {
    generated_at: nowIso(),
    scope: projectId && projectId !== 'all' ? 'project' : 'all',
    counts: countByStatus(db, clauses, params),
    by_kind: groupCount('kind', FEEDBACK_KINDS),
    by_severity: groupCount('severity', FEEDBACK_SEVERITIES),
    by_source: groupCount('source', FEEDBACK_SOURCES),
    by_page: byPageRows.map((row) => ({ page_url: row.page_url, count: row.count })),
    trend,
  };
}
