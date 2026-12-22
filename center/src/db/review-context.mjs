// P1 §3.1 Review Workspace：评审工作台上下文。
// 目标：一次请求（有限批量查询）拿全「任务与依据 / 证据与 diff / 检查项与结论」三栏所需数据。
// 约定（docs/p1/P1-spec.md §6.1）：
// - 每类实体最多一条 SQL，不 N+1；只读，不改变任何状态；
// - 任务或需求不存在时降级为空并在 degraded 里标注，HTTP 仍 200；只有 submission 不存在才 404；
// - can_review_detail 复用 auth/policy.mjs 的 assertCan / assertProjectRole，不新写权限矩阵；
// - submissions[] / reviews[] / comments[] 各限 20，超出 truncated=true。

import crypto from 'node:crypto';
import { decodeJson, nowIso } from './json.mjs';import { factsByIds, summarizeFact } from './facts.mjs';
import { checkBoundary } from '../boundary/match.mjs';
import { normalizeResult } from './checklist.mjs';
import { serializeComment } from './submission-comments.mjs';
import { authMode } from '../config.mjs';
import {
  PROJECT_ROLE_ACTIONS,
  assertCan,
  assertProjectRole,
  bearerToken,
  resolveRequestActor,
} from '../auth/policy.mjs';

/** 关联实体（主干/约定/提交/认领/事实）单次查询上限。 */
export const MAX_RELATED = 200;
/** 制品单次查询上限。 */
export const MAX_ARTIFACTS = 50;
/** 列表型字段（submissions / reviews / comments）单次返回上限。 */
export const MAX_LIST_ITEMS = 20;
/** 制品内容内联上限；超过则不返回正文，只给长度与摘要。 */
export const ARTIFACT_CONTENT_INLINE_MAX = 8192;

const EVIDENCE_KINDS = ['text', 'log', 'artifact'];

/** 提交行 + 所属项目 ID（一条 JOIN 拿到，避免再查任务）。 */
export function getSubmissionRow(db, submissionId) {
  const row = db.prepare(`SELECT s.*, t.project_id AS project_id
    FROM submissions s LEFT JOIN tasks t ON t.task_id = s.task_id
    WHERE s.submission_id = ?`).get(submissionId);
  return parseSubmissionRow(row);
}

function parseSubmissionRow(row) {
  if (!row) return null;
  return {
    ...row,
    commit_refs: decodeJson(row.commit_refs, []).map((ref) => {
      if (typeof ref === 'string') return { hash: ref.trim(), verified: null };
      return {
        ...ref,
        hash: String(ref.hash ?? ref.sha ?? ref.commit_sha ?? '').trim(),
        verified: ref.verified === undefined ? null : ref.verified,
        repository_id: ref.repository_id ?? null,
      };
    }),
    known_gaps: decodeJson(row.known_gaps, []),
    artifacts: decodeJson(row.artifacts, []),
    external_fact_ids: decodeJson(row.external_fact_ids, []),
    check_results: decodeJson(row.check_results, []),
    changed_files: decodeJson(row.changed_files, []),
  };
}

function parseTaskRow(row) {
  if (!row) return null;
  return {
    ...row,
    serves_item_ids: decodeJson(row.serves_item_ids, []),
    acceptance_evidence: decodeJson(row.acceptance_evidence, []),
    blocked_by: decodeJson(row.blocked_by, []),
    allowed_paths: decodeJson(row.allowed_paths, []),
    done_when: parseDoneWhen(row.done_when),
  };
}

/** 旧数据里 done_when 存的是字符串数组；读出时统一补成 { text, check }。 */
function parseDoneWhen(raw) {
  const list = decodeJson(raw, []);
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    if (typeof item === 'string') return { text: item, check: { kind: 'manual' } };
    if (!item || typeof item !== 'object') {
      return { text: String(item), check: { kind: 'manual' } };
    }
    const check = item.check && typeof item.check === 'object' ? item.check : { kind: 'manual' };
    return {
      text: String(item.text ?? ''),
      check: check.kind === 'command'
        ? { kind: 'command', run: String(check.run ?? '') }
        : { kind: 'manual' },
    };
  }).filter((item) => item.text !== '');
}

function parseTrunkItem(row) {
  return {
    ...row,
    relations: decodeJson(row.relations, []),
    source_refs: decodeJson(row.source_refs, []),
  };
}

function parseConventionPack(row) {
  return { ...row, rules: decodeJson(row.rules, []) };
}

function parseReviewRow(row) {
  return { ...row, criterion_results: decodeJson(row.criterion_results, []) };
}

function summarizeArtifact(row) {
  const content = decodeJson(row.content, {});
  const serialized = JSON.stringify(content) ?? '';
  const { content: _dropped, ...rest } = row;
  if (serialized.length <= ARTIFACT_CONTENT_INLINE_MAX) {
    return { ...rest, content };
  }
  return { ...rest, content_omitted: true, content_chars: serialized.length };
}

/** 证据统一成 { kind, ref, label }[]；无证据返回 []。 */
function normalizeEvidence(value) {
  const list = Array.isArray(value)
    ? value
    : (value === undefined || value === null || value === '' ? [] : [value]);
  return list.map((item) => {
    if (typeof item === 'string') return { kind: 'text', ref: '', label: item };
    if (!item || typeof item !== 'object') {
      return { kind: 'text', ref: '', label: String(item) };
    }
    return {
      kind: EVIDENCE_KINDS.includes(item.kind) ? item.kind : 'text',
      ref: String(item.ref ?? ''),
      label: String(item.label ?? item.text ?? ''),
    };
  }).filter((item) => item.label !== '' || item.ref !== '');
}

/** 边界外的文件补上原因，便于前端直接展示。 */
function boundaryView(allowed, changed) {
  const boundary = checkBoundary({ allowed, changed });
  return {
    status: boundary.status,
    allowed: boundary.allowed,
    changed: boundary.changed,
    outside: boundary.outside.map((file) => ({ path: file, reason: 'outside_allowed_paths' })),
  };
}

/**
 * 完成条件逐条结果：优先取最近一次评审的判定，其次取提交自述的自测结果，
 * 都没有则标为 uncovered。result_source 标明结果来源，便于区分「已确认」与「自述」。
 * 自报但不在 done_when 里的检查项单独追加（source='check_result'），供核对自述与完成条件的差距。
 */
function buildChecklist(doneWhen, submission, reviews) {
  const selfResults = new Map();
  for (const item of submission?.check_results ?? []) {
    if (item && item.criterion) selfResults.set(String(item.criterion), item);
  }
  const reviewResults = new Map();
  for (const review of reviews) {
    for (const item of review.criterion_results ?? []) {
      if (item && item.criterion) {
        reviewResults.set(String(item.criterion), { ...item, reviewed_at: review.reviewed_at });
      }
    }
  }

  const checklist = doneWhen.map((item, index) => {
    const fromReview = reviewResults.get(item.text);
    const fromSelf = selfResults.get(item.text);
    const source = fromReview ?? fromSelf;
    return {
      criterion_id: `dw_${index}`,
      criterion: item.text,
      check: item.check,
      latest_result: source ? normalizeResult(source.result) : 'uncovered',
      evidence: normalizeEvidence(source?.evidence),
      source: 'done_when',
      result_source: fromReview ? 'review' : fromSelf ? 'check_result' : null,
    };
  });

  const known = new Set(doneWhen.map((item) => item.text));
  let extra = 0;
  for (const [criterion, item] of selfResults) {
    if (known.has(criterion)) continue;
    checklist.push({
      criterion_id: `cr_${extra}`,
      criterion,
      check: { kind: 'manual' },
      latest_result: normalizeResult(item.result),
      evidence: normalizeEvidence(item.evidence),
      source: 'check_result',
      result_source: 'check_result',
    });
    extra += 1;
  }
  return checklist;
}

/** 可评审的角色集合，从现有策略表推导，不硬编码。 */
function requiredReviewRoles() {
  return Object.entries(PROJECT_ROLE_ACTIONS)
    .filter(([, actions]) => actions.includes('review.record'))
    .map(([role]) => role);
}

function detail(code, message, requiredRoles, actorType) {
  return { code, message, required_roles: requiredRoles, actor_type: actorType };
}

function hasConfirmedReview(db, submissionId) {
  if (!submissionId) return false;
  return Boolean(db.prepare(`SELECT 1 AS hit FROM reviews
    WHERE submission_id = ? AND conclusion = 'confirm' LIMIT 1`).get(submissionId));
}

/**
 * 评审资格明细：复用 assertCan / assertProjectRole，不新写权限矩阵。
 * code ∈ ok | not_authenticated | actor_inactive | not_project_member | self_review | already_reviewed。
 * @param {object} db
 * @param {object} req HTTP 请求（读取 Authorization）
 * @param {{task?: object, submission?: object, actorId?: string|null}} target
 */
export function reviewPermissionDetail(db, req, { task, submission, actorId } = {}) {
  const projectId = task?.project_id ?? submission?.project_id ?? null;
  const requiredRoles = requiredReviewRoles();

  const state = resolveRequestActorState(db, req);

  if (state.reason === 'actor_inactive') {
    return detail('actor_inactive', `主体已停用：${state.actor.display_name}`, requiredRoles, state.actor.type);
  }
  if (state.reason !== 'ok' && state.reason !== 'no_token') {
    return detail('not_authenticated', '凭据无效、已撤销或已过期', requiredRoles, null);
  }

  if (state.actor) {
    const { actor } = state;
    try {
      assertCan(db, req, 'review.record', { project_id: projectId });
    } catch (error) {
      if (error?.code === 'HUMAN_ACTION_REQUIRED') {
        return detail('not_authenticated', `评审仅限人类主体，当前主体是 ${actor.type}`, requiredRoles, actor.type);
      }
      return detail('not_authenticated', String(error?.message ?? '鉴权失败'), requiredRoles, actor.type);
    }

    try {
      assertProjectRole(db, { actor, actor_type: actor.type }, 'review.record', { project_id: projectId });
    } catch {
      return detail(
        'not_project_member',
        `需要项目 ${projectId ?? '(未知)'} 的 ${requiredRoles.join(' / ')} 角色`,
        requiredRoles,
        actor.type,
      );
    }

    return finishPermission(db, actor, submission, projectId, requiredRoles);
  }

  // 无 token：required 模式拒绝；optional 模式按 legacy 放行。
  if (authMode() === 'required') {
    return detail('not_authenticated', '需要 Authorization: Bearer <token> 才能评审', requiredRoles, 'legacy');
  }
  if (actorId) {
    const row = db.prepare('SELECT * FROM actors WHERE actor_id = ?').get(actorId);
    if (!row) return detail('not_authenticated', `主体不存在：${actorId}`, requiredRoles, 'legacy');
    if (row.status !== 'active') {
      return detail('actor_inactive', `主体已停用：${row.display_name}`, requiredRoles, row.type);
    }
    return finishPermission(db, row, submission, projectId, requiredRoles);
  }
  return detail('ok', '兼容期未鉴权放行（legacy）', requiredRoles, 'legacy');
}

/** 通过鉴权后的领域判断：自评与重复评审。 */
function finishPermission(db, actor, submission, projectId, requiredRoles) {
  const submitter = String(submission?.submitted_by ?? '');
  if (submitter && (submitter === actor.actor_id || submitter === actor.display_name)) {
    return detail('self_review', '不能评审自己提交的成果，需要他人复核', requiredRoles, actor.type);
  }
  if (hasConfirmedReview(db, submission?.submission_id)) {
    return detail('already_reviewed', '该提交已经确认通过', requiredRoles, actor.type);
  }
  return detail('ok', '可以评审', requiredRoles, actor.type);
}

/** 评论资格：active 主体可评；无 token 时按 legacy 兼容期放行。 */
function canComment(db, req, actorId) {
  const token = bearerToken(req);
  const resolved = token ? resolveRequestActor(db, req) : null;
  if (token && !resolved) return false;
  if (resolved) return resolved.actor.status === 'active';
  if (authMode() === 'required') return false;
  if (!actorId) return true;
  const row = db.prepare('SELECT status FROM actors WHERE actor_id = ?').get(actorId);
  return row ? row.status === 'active' : false;
}

/**
 * 解析请求主体并区分「凭据无效」与「主体停用」。
 * 说明：actors.findActorByToken 对停用主体返回 null，无法区分两者；
 * 这里按与 actors.mjs 相同的 token 哈希方案（sha256 hex）补查一次凭据。
 * @returns {{actor: object|null, credential: object|null,
 *   reason: 'no_token'|'ok'|'invalid_token'|'revoked'|'expired'|'actor_missing'|'actor_inactive'}}
 */
export function resolveRequestActorState(db, req) {
  const token = bearerToken(req);
  if (!token) return { actor: null, credential: null, reason: 'no_token' };

  const resolved = resolveRequestActor(db, req);
  if (resolved) return { actor: resolved.actor, credential: resolved.credential, reason: 'ok' };

  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const credential = db
    .prepare('SELECT * FROM actor_credentials WHERE token_hash = ?')
    .get(hash);
  if (!credential) return { actor: null, credential: null, reason: 'invalid_token' };
  if (credential.revoked_at) return { actor: null, credential, reason: 'revoked' };
  if (credential.expires_at && credential.expires_at <= nowIso()) {
    return { actor: null, credential, reason: 'expired' };
  }
  const actor = db.prepare('SELECT * FROM actors WHERE actor_id = ?').get(credential.actor_id);
  if (!actor) return { actor: null, credential, reason: 'actor_missing' };
  if (actor.status !== 'active') return { actor, credential, reason: 'actor_inactive' };
  return { actor, credential, reason: 'invalid_token' };
}

function listReviewers(db, projectId) {
  if (!projectId) return [];
  return db.prepare(`SELECT m.actor_id, m.roles, a.display_name, a.type, a.status
    FROM project_members m JOIN actors a ON a.actor_id = m.actor_id
    WHERE m.project_id = ?
    ORDER BY m.actor_id ASC LIMIT ?`).all(projectId, MAX_RELATED)
    .map((row) => ({
      actor_id: row.actor_id,
      display_name: row.display_name,
      roles: decodeJson(row.roles, []),
      type: row.type,
      status: row.status,
    }));
}

/**
 * 组装评审工作台上下文。
 * @param {object} db
 * @param {string} submissionId
 * @param {{req?: object, actorId?: string|null}} [options] req 用于复用现有鉴权策略
 * @returns {object|null} 提交不存在时返回 null
 */
export function buildReviewContext(db, submissionId, options = {}) {
  const submission = getSubmissionRow(db, submissionId);
  if (!submission) return null;

  const projectId = submission.project_id ?? null;
  const degraded = [];

  const task = submission.task_id
    ? parseTaskRow(db.prepare('SELECT * FROM tasks WHERE task_id = ?').get(submission.task_id))
    : null;
  if (!task) degraded.push('task');

  const requirement = task?.requirement_id
    ? db.prepare('SELECT * FROM requirements WHERE requirement_id = ?').get(task.requirement_id) ?? null
    : null;
  if (task && !requirement) degraded.push('requirement');

  const servesItemIds = (task?.serves_item_ids ?? []).slice(0, MAX_RELATED);
  const trunkItems = servesItemIds.length
    ? db.prepare(`SELECT * FROM trunk_items WHERE item_id IN (${servesItemIds.map(() => '?').join(', ')})
        ORDER BY created_at ASC, item_id ASC`).all(...servesItemIds).map(parseTrunkItem)
    : [];

  const conventions = projectId
    ? db.prepare(`SELECT * FROM convention_packs
        WHERE project_id = ? AND status = 'active'
        ORDER BY created_at DESC, pack_id DESC LIMIT ?`)
      .all(projectId, MAX_RELATED).map(parseConventionPack)
    : [];

  const artifacts = projectId
    ? db.prepare(`SELECT * FROM artifacts
        WHERE project_id = ?
          AND (status = 'published' OR source_task_id = ? OR source_submission_id = ?)
        ORDER BY created_at DESC, artifact_id DESC LIMIT ?`)
      .all(projectId, submission.task_id, submissionId, MAX_ARTIFACTS).map(summarizeArtifact)
    : [];

  const claims = submission.task_id
    ? db.prepare(`SELECT * FROM claims WHERE task_id = ?
        ORDER BY claimed_at ASC, claim_id ASC LIMIT ?`).all(submission.task_id, MAX_RELATED)
    : [];

  const submissionRows = submission.task_id
    ? db.prepare(`SELECT * FROM submissions WHERE task_id = ?
        ORDER BY submitted_at ASC, submission_id ASC LIMIT ?`)
      .all(submission.task_id, MAX_LIST_ITEMS + 1)
    : [];
  const submissions = submissionRows.slice(0, MAX_LIST_ITEMS).map((row) => {
    const parsed = parseSubmissionRow(row);
    return { ...parsed, boundary: boundaryView(task?.allowed_paths ?? [], parsed.changed_files ?? []) };
  });

  const reviewRows = db.prepare(`SELECT * FROM reviews WHERE submission_id = ?
    ORDER BY reviewed_at ASC, review_id ASC LIMIT ?`).all(submissionId, MAX_LIST_ITEMS + 1);
  const reviews = reviewRows.slice(0, MAX_LIST_ITEMS).map(parseReviewRow);

  const commentRows = db.prepare(`SELECT * FROM submission_comments
    WHERE submission_id = ? ORDER BY created_at ASC, comment_id ASC LIMIT ?`)
    .all(submissionId, MAX_LIST_ITEMS + 1);
  const comments = commentRows.slice(0, MAX_LIST_ITEMS).map(serializeComment);

  const factIds = (submission.external_fact_ids ?? []).slice(0, MAX_RELATED);
  const facts = factsByIds(db, factIds).map(summarizeFact);

  const permission = reviewPermissionDetail(db, options.req, {
    task,
    submission,
    actorId: options.actorId ?? null,
  });

  return {
    project_id: projectId,
    submission,
    task,
    requirement,
    trunk_items: trunkItems,
    conventions,
    artifacts,
    claims,
    submissions,
    reviews,
    comments,
    facts,
    boundary: boundaryView(task?.allowed_paths ?? [], submission.changed_files ?? []),
    checklist: buildChecklist(task?.done_when ?? [], submission, reviews),
    reviewers: listReviewers(db, projectId),
    can_review: permission.code === 'ok',
    can_review_detail: permission,
    can_comment: canComment(db, options.req, options.actorId ?? null),
    actor_id: options.actorId ?? null,
    degraded,
    truncated: {
      submissions: submissionRows.length > MAX_LIST_ITEMS,
      reviews: reviewRows.length > MAX_LIST_ITEMS,
      comments: commentRows.length > MAX_LIST_ITEMS,
    },
    generated_at: nowIso(),
  };
}
