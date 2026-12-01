// Center 提交与评审存储（T7 归置）。

import { appendEvent } from './events.mjs';
import { enqueueFromEvent } from '../protocol/outbox.mjs';
import { notifyReviewRequested } from '../notify/notifier.mjs';
import { REVIEW_CONCLUSIONS } from './enums.mjs';
import { assertClaimValid, activeOwnerClaim } from './claims.mjs';
import { getTask } from './tasks.mjs';
import { factsByIds, summarizeFact } from './facts.mjs';
import { answerQuestion, getQuestion } from './questions.mjs';
import { coverageOf, normalizeResult } from './checklist.mjs';
import { checkBoundary } from '../boundary/match.mjs';
import {
  decodeJson,
  encodeJson,
  jsonField,
  newId,
  nowIso,
  pick,
  required,
} from './json.mjs';

const INSERT_SUBMISSION = `INSERT INTO submissions (
  submission_id, task_id, claim_id, commit_refs, summary, self_test,
  known_gaps, artifacts, external_fact_ids, check_results,
  changed_files, changed_files_source, submitted_by, submitted_at, created_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

function parseSubmission(row) {
  if (!row) return null;
  return {
    ...row,
    commit_refs: decodeJson(row.commit_refs, []).map(withVerification),
    known_gaps: decodeJson(row.known_gaps, []),
    artifacts: decodeJson(row.artifacts, []),
    external_fact_ids: decodeJson(row.external_fact_ids, []),
    check_results: decodeJson(row.check_results, []),
    changed_files: decodeJson(row.changed_files, []),
  };
}

/**
 * 从 git 事实里取某个提交改过的文件。
 * 事实优先于自述：代码不会说谎，自述会。
 */
function factFilesFor(db, projectId, hash) {
  if (!hash) return [];
  let fact = db.prepare(`SELECT payload FROM external_facts
    WHERE project_id = ? AND source = 'git' AND kind = 'commit' AND external_id = ?`)
    .get(projectId, hash);
  if (!fact) {
    const prefixed = db.prepare(`SELECT payload FROM external_facts
      WHERE project_id = ? AND source = 'git' AND kind = 'commit' AND external_id LIKE ?
      LIMIT 2`).all(projectId, `${hash}%`);
    if (prefixed.length === 1) fact = prefixed[0];
  }
  if (!fact) return [];
  let payload;
  try {
    payload = JSON.parse(fact.payload);
  } catch {
    return [];
  }
  const files = payload?.files_changed ?? payload?.files ?? [];
  return Array.isArray(files) ? files.map((file) => String(file).trim()).filter(Boolean) : [];
}

/**
 * 归并两处改动来源：git 事实 + 自报。
 * @returns {{files: string[], source: 'fact'|'self'|'mixed'|'none'}}
 */
function collectChangedFiles(db, projectId, commitRefs, selfReported) {
  const fromFacts = new Set();
  for (const ref of commitRefs) {
    for (const file of factFilesFor(db, projectId, refHash(ref))) fromFacts.add(file);
  }
  const fromSelf = new Set(
    (Array.isArray(selfReported) ? selfReported : [])
      .filter((file) => typeof file === 'string' && file.trim())
      .map((file) => file.trim().replace(/\\/g, '/')),
  );

  const merged = [...new Set([...fromFacts, ...fromSelf])];
  let source = 'none';
  if (fromFacts.size && fromSelf.size) source = 'mixed';
  else if (fromFacts.size) source = 'fact';
  else if (fromSelf.size) source = 'self';
  return { files: merged, source };
}

/** 提取提交引用里的 hash；兼容 hash / sha / commit_sha 三种写法。 */
function refHash(ref) {
  if (typeof ref === 'string') return ref.trim();
  if (!ref || typeof ref !== 'object') return '';
  return String(ref.hash ?? ref.sha ?? ref.commit_sha ?? '').trim();
}

/** 读取视图：保证每条引用都有 verified 字段，未核对为 null。 */
function withVerification(ref) {
  const hash = refHash(ref);
  if (typeof ref === 'string') return { hash, verified: null };
  return {
    ...ref,
    hash,
    verified: ref.verified === undefined ? null : ref.verified,
    repository_id: ref.repository_id ?? null,
    verified_at: ref.verified_at ?? null,
  };
}

/**
 * 校验 commit_refs：必须是非空数组；每项是非空字符串，
 * 或含 repo/branch/hash 至少一项的对象。
 */
function normalizeCommitRefs(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('缺少必填字段：commit_refs（必须是非空数组）');
  }
  value.forEach((item, index) => {
    const position = `第 ${index + 1} 项`;
    if (typeof item === 'string') {
      if (item.trim() === '') {
        throw new Error(`commit_refs ${position} 不能为空字符串`);
      }
      return;
    }
    if (item && typeof item === 'object') {
      if (!pick(item, 'repo') && !pick(item, 'branch') && !pick(item, 'hash')) {
        throw new Error(`commit_refs ${position}必须包含 repo/branch/hash`);
      }
      return;
    }
    throw new Error(`commit_refs ${position} 必须是非空字符串或对象`);
  });
  return value;
}

/**
 * 校验提交携带的自测结果：只做形状检查，不参与门禁。
 * 每项 { criterion, result, evidence?, ran? }。
 */
function normalizeCheckResults(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error('check_results 必须是数组');
  return value.map((item, index) => {
    const position = `第 ${index + 1} 项`;
    if (!item || typeof item !== 'object') {
      throw Object.assign(new Error(`check_results ${position} 必须是对象`), {
        code: 'CHECK_RESULT_INVALID',
        status: 400,
      });
    }
    const criterion = pick(item, 'criterion');
    if (!criterion || String(criterion).trim() === '') {
      throw Object.assign(new Error(`check_results ${position} 缺少 criterion`), {
        code: 'CHECK_RESULT_INVALID',
        status: 400,
      });
    }
    return {
      criterion: String(criterion).trim(),
      result: normalizeResult(pick(item, 'result')),
      evidence: pick(item, 'evidence') ?? '',
      ran: pick(item, 'ran') ?? null,
    };
  });
}

/**
 * 登记任务成果提交。必填 task_id、commit_refs（非空）、summary、submitted_by。
 * 必须持有该任务的 active 认领（本人），且租约未过期：
 * - 传 claim_id 时按该认领校验（可用 fencing_token 防旧权利写入）；
 * - 不传 claim_id 时按提交人查找 active 认领（兼容旧调用）。
 * 只有 owner 的提交会把任务置为 submitted；协作者的提交只记为贡献。
 * @returns {object} 已解析 JSON 字段的完整提交行（含 contribution 标记）
 */
export function createSubmission(db, input = {}) {
  const submissionId = pick(input, 'submission_id', 'submissionId') ?? newId('sub');
  const taskId = required(input, 'task_id', 'taskId');
  const summary = required(input, 'summary');
  const submittedBy = required(input, 'submitted_by', 'submittedBy');
  const commitRefs = normalizeCommitRefs(pick(input, 'commit_refs', 'commitRefs'));

  const task = getTask(db, taskId);
  if (!task) throw new Error(`任务不存在：${taskId}`);

  db.exec('BEGIN');
  try {
    const claimIdInput = pick(input, 'claim_id', 'claimId');
    let claim;
    if (claimIdInput) {
      claim = assertClaimValid(db, claimIdInput, {
        actor_id: submittedBy,
        fencing_token: pick(input, 'fencing_token', 'fencingToken'),
      });
      if (claim.task_id !== taskId) {
        throw Object.assign(new Error('认领不属于该任务'), {
          code: 'CLAIM_NOT_OWNED',
          status: 409,
        });
      }
    } else {
      claim = db.prepare(`SELECT * FROM claims WHERE task_id = ? AND status = 'active'
        AND (actor_id = ? OR worker_id = ?)
        ORDER BY claimed_at ASC, claim_id ASC LIMIT 1`).get(taskId, submittedBy, submittedBy);
      if (!claim) {
        throw Object.assign(new Error('只有当前活跃认领的认领者本人才能提交成果'), {
          code: 'SUBMISSION_NOT_ALLOWED',
          status: 409,
        });
      }
      // 旧调用没有 fencing，但仍必须租约有效。
      claim = assertClaimValid(db, claim.claim_id, { actor_id: submittedBy });
    }

    const isOwner = (claim.role ?? 'owner') === 'owner';
    const now = pick(input, 'submitted_at', 'submittedAt') ?? nowIso();

    // 外部事实只是证据：必须存在且属于同一项目，否则拒绝引用。
    const factIds = [...new Set((pick(input, 'external_fact_ids', 'externalFactIds') ?? [])
      .filter((id) => typeof id === 'string' && id.trim()))];
    if (factIds.length) {
      const facts = factsByIds(db, factIds);
      const found = new Set(facts.map((fact) => fact.fact_id));
      const missing = factIds.filter((id) => !found.has(id));
      if (missing.length) {
        throw Object.assign(new Error(`事实不存在：${missing.join(', ')}`), {
          code: 'FACT_NOT_FOUND',
          status: 400,
        });
      }
      const foreign = facts.filter((fact) => fact.project_id !== task.project_id);
      if (foreign.length) {
        throw Object.assign(
          new Error(`事实不属于任务所在项目：${foreign.map((fact) => fact.fact_id).join(', ')}`),
          { code: 'FACT_PROJECT_MISMATCH', status: 400 },
        );
      }
    }

    // 提交里的 commit hash 若已同步为项目事实，自动挂上证据：代码不说谎，自述才可能说谎。
    const commitHashes = commitRefs
      .map((ref) => (typeof ref === 'string' ? ref : ref?.hash))
      .filter((hash) => typeof hash === 'string' && hash.trim())
      .map((hash) => hash.trim());
    for (const hash of commitHashes) {
      const fact = db.prepare(`SELECT fact_id FROM external_facts
        WHERE project_id = ? AND source = 'git' AND kind = 'commit' AND external_id = ?`).get(task.project_id, hash);
      if (fact) factIds.push(fact.fact_id);
      else {
        // 只允许前缀匹配完整 sha，避免把短哈希误挂到别的提交上。
        const prefixed = db.prepare(`SELECT fact_id FROM external_facts
          WHERE project_id = ? AND source = 'git' AND kind = 'commit' AND external_id LIKE ?
          LIMIT 2`).all(task.project_id, `${hash}%`);
        if (prefixed.length === 1) factIds.push(prefixed[0].fact_id);
      }
    }

    const changed = collectChangedFiles(
      db,
      task.project_id,
      commitRefs,
      pick(input, 'changed_files', 'changedFiles'),
    );

    db.prepare(INSERT_SUBMISSION).run(
      submissionId,
      taskId,
      claim.claim_id,
      encodeJson(commitRefs),
      summary,
      pick(input, 'self_test', 'selfTest'),
      jsonField(input, 'known_gaps'),
      jsonField(input, 'artifacts'),
      encodeJson([...new Set(factIds)]),
      encodeJson(normalizeCheckResults(pick(input, 'check_results', 'checkResults'))),
      encodeJson(changed.files),
      changed.source,
      isOwner ? submittedBy : `${submittedBy} (collaborator)`,
      now,
      pick(input, 'created_at', 'createdAt') ?? now,
    );

    if (isOwner) {
      db.prepare(`UPDATE tasks SET status = 'submitted', revision = revision + 1 WHERE task_id = ?`)
        .run(taskId);
    }

    // 探索任务交付时可以顺手回答关联的待决问题（同事务内完成）。
    const resolveQuestion = pick(input, 'resolve_question', 'resolveQuestion');
    if (resolveQuestion === true || resolveQuestion === 'true') {
      const questionId = task.related_question_id;
      if (!questionId || String(questionId).trim() === '') {
        throw Object.assign(new Error('该任务没有关联待决问题，不能标记为已解决'), {
          code: 'QUESTION_NOT_LINKED',
          status: 400,
        });
      }
      const question = getQuestion(db, questionId);
      if (!question) {
        throw Object.assign(new Error(`待决问题不存在：${questionId}`), {
          code: 'QUESTION_NOT_FOUND',
          status: 400,
        });
      }
      answerQuestion(db, questionId, { answer: summary, answered_by: submittedBy });
    }

    const submissionEvent = appendEvent(db, {
      project_id: task.project_id,
      object_type: 'submission',
      object_id: submissionId,
      event_type: isOwner ? 'submission.created' : 'submission.contributed',
      actor: submittedBy,
      occurred_at: now,
      reason: summary,
      refs: [taskId, claim.claim_id],
    });
    enqueueFromEvent(db, submissionEvent);

    const submission = getSubmission(db, submissionId);
    db.exec('COMMIT');
    // 通知在事务外发送：提醒失败不应回滚已生效的提交。
    if (isOwner) {
      try {
        notifyReviewRequested(db, task, submission, submittedBy);
      } catch {
        // 忽略通知异常
      }
    }
    return { ...submission, contribution: !isOwner };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/**
 * 核对提交引用的 commit 是否真实存在于本项目的 git 事实中。
 * 只写 commit_refs 的核对标记，不改变提交与任务状态。
 */
export function verifySubmissionCommits(db, submissionId, input = {}) {
  const submission = getSubmission(db, submissionId);
  if (!submission) throw Object.assign(new Error(`提交不存在：${submissionId}`), { status: 404 });
  const task = getTask(db, submission.task_id);
  const projectId = task?.project_id;
  if (!projectId) throw Object.assign(new Error('提交关联的任务不存在'), { status: 404 });

  const checkedAt = nowIso();
  const verified = [];
  const unverified = [];

  const refs = submission.commit_refs.map((ref) => {
    const hash = refHash(ref);
    if (!hash) {
      unverified.push({ hash: '', reason: 'MISSING_HASH' });
      return { ...ref, verified: false, repository_id: null, verified_at: checkedAt };
    }
    // 精确匹配优先；短哈希只有唯一前缀命中才判定为已核对。
    let fact = db.prepare(`SELECT fact_id, repository_id FROM external_facts
      WHERE project_id = ? AND source = 'git' AND kind = 'commit' AND external_id = ?`).get(projectId, hash);
    if (!fact) {
      const prefix = db.prepare(`SELECT fact_id, repository_id FROM external_facts
        WHERE project_id = ? AND source = 'git' AND kind = 'commit' AND external_id LIKE ? LIMIT 2`)
        .all(projectId, `${hash}%`);
      if (prefix.length === 1) fact = prefix[0];
    }
    if (fact) {
      verified.push({ hash, repository_id: fact.repository_id ?? null, fact_id: fact.fact_id });
      return { ...ref, hash, verified: true, repository_id: fact.repository_id ?? null, verified_at: checkedAt };
    }
    unverified.push({ hash, reason: 'NOT_FOUND' });
    return { ...ref, hash, verified: false, repository_id: null, verified_at: checkedAt };
  });

  db.prepare('UPDATE submissions SET commit_refs = ? WHERE submission_id = ?')
    .run(encodeJson(refs), submissionId);

  // 事实里可能有提交改动的文件：核对时补全，并重新计算边界。
  const known = collectChangedFiles(db, projectId, refs, submission.changed_files);
  db.prepare('UPDATE submissions SET changed_files = ?, changed_files_source = ? WHERE submission_id = ?')
    .run(encodeJson(known.files), known.source, submissionId);

  appendEvent(db, {
    project_id: projectId,
    object_type: 'submission',
    object_id: submissionId,
    event_type: 'submission.commits_verified',
    actor: pick(input, 'actor_id', 'actorId') ?? 'system',
    occurred_at: checkedAt,
    reason: `已核对 ${verified.length} / 未找到 ${unverified.length}`,
    refs: verified.map((one) => one.hash),
  });

  const boundary = checkBoundary({ allowed: task?.allowed_paths ?? [], changed: known.files });
  return { verified, unverified, checked_at: checkedAt, changed_files: known.files, boundary };
}
export function getSubmission(db, submissionId) {
  const submission = parseSubmission(
    db.prepare('SELECT * FROM submissions WHERE submission_id = ?').get(submissionId),
  );
  if (!submission) return null;
  const facts = factsByIds(db, submission.external_fact_ids).map(summarizeFact);
  const task = getTask(db, submission.task_id);
  const boundary = checkBoundary({
    allowed: task?.allowed_paths ?? [],
    changed: submission.changed_files ?? [],
  });
  return { ...submission, external_facts: facts, boundary };
}

/** 列出提交，可按 task_id 过滤，按提交时间升序。 */
export function listSubmissions(db, query = {}) {
  const taskId = pick(query, 'task_id', 'taskId');
  const where = taskId ? 'WHERE task_id = ?' : '';
  const params = taskId ? [taskId] : [];
  const rows = db
    .prepare(
      `SELECT * FROM submissions ${where}
       ORDER BY submitted_at ASC, submission_id ASC`,
    )
    .all(...params);
  const allowedByTask = new Map();
  return rows.map((row) => {
    const parsed = parseSubmission(row);
    if (!allowedByTask.has(parsed.task_id)) {
      allowedByTask.set(parsed.task_id, getTask(db, parsed.task_id)?.allowed_paths ?? []);
    }
    return {
      ...parsed,
      boundary: checkBoundary({ allowed: allowedByTask.get(parsed.task_id), changed: parsed.changed_files }),
    };
  });
}

// -------------------------------------------------------------------- 评审

const INSERT_REVIEW = `INSERT INTO reviews (
  review_id, submission_id, reviewer_id, conclusion, criterion_results,
  reason, self_review, reviewed_at, created_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;

function parseReview(row) {
  if (!row) return null;
  return { ...row, criterion_results: decodeJson(row.criterion_results, []) };
}

/** 校验逐项条件结果：每项至少含 criterion 与 result；evidence / ran 可空。 */
function normalizeCriterionResults(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error('criterion_results 必须是数组');
  return value.map((item, index) => {
    const position = `第 ${index + 1} 项`;
    if (!item || typeof item !== 'object') {
      throw new Error(`criterion_results ${position} 必须是对象`);
    }
    const criterion = pick(item, 'criterion');
    const result = pick(item, 'result');
    if (!criterion) throw new Error(`criterion_results ${position} 缺少 criterion`);
    if (!result) throw new Error(`criterion_results ${position} 缺少 result`);
    const ran = pick(item, 'ran');
    return {
      criterion: String(criterion).trim(),
      result: normalizeResult(result) === 'pass' ? 'pass' : 'fail',
      evidence: pick(item, 'evidence') ?? '',
      ran: ran === undefined || ran === null || String(ran).trim() === '' ? null : String(ran).trim(),
    };
  });
}

/**
 * 记录对某次提交的评审，并在同一事务内推进任务状态：
 * - confirm：任务 accepted，写 review.confirmed；
 * - reject：任务 rework，当前 active 认领置 released（写 task.released、review.rejected）；
 * - needs_info：任务保持 submitted，写 review.needs_info。
 * self_review 由 reviewer_id 与提交人是否相同自动判定。
 * @returns {object} 已解析 JSON 字段的完整评审行
 */
export function createReview(db, input = {}) {
  const reviewId = pick(input, 'review_id', 'reviewId') ?? newId('rev');
  const submissionId = required(input, 'submission_id', 'submissionId');
  const reviewerId = required(input, 'reviewer_id', 'reviewerId');
  const conclusion = required(input, 'conclusion');

  if (!REVIEW_CONCLUSIONS.includes(conclusion)) {
    throw new Error(`非法的评审结论：${conclusion}`);
  }

  const submission = getSubmission(db, submissionId);
  if (!submission) throw new Error(`提交不存在：${submissionId}`);

  const criterionResults = normalizeCriterionResults(
    pick(input, 'criterion_results', 'criterionResults'),
  );
  if (conclusion === 'confirm' && criterionResults.length === 0) {
    throw new Error('结论为 confirm 时必须提供非空的 criterion_results');
  }

  const reason = pick(input, 'reason');
  if (conclusion === 'reject' && !reason) {
    throw new Error('结论为 reject 时必须提供 reason，说明未满足的条件或缺少的证据');
  }

  const task = getTask(db, submission.task_id);
  if (!task) throw new Error(`任务不存在：${submission.task_id}`);

  // 按块验收：评审条目必须能对上任务的完成条件，不能自造。
  const coverage = coverageOf(task.done_when, criterionResults);
  if (coverage.unknown.length > 0) {
    throw Object.assign(
      new Error(`评审条目不在任务完成条件中：${coverage.unknown.join('；')}`),
      { code: 'CRITERION_UNKNOWN', status: 400, details: { unknown: coverage.unknown } },
    );
  }
  if (conclusion === 'confirm') {
    if (coverage.uncovered.length > 0) {
      throw Object.assign(
        new Error(`还有 ${coverage.uncovered.length} 条完成条件未覆盖：${coverage.uncovered.join('；')}`),
        { code: 'DONE_WHEN_UNCOVERED', status: 400, details: { uncovered: coverage.uncovered } },
      );
    }
    if (coverage.failed > 0) {
      const failed = criterionResults
        .filter((item) => item.result !== 'pass')
        .map((item) => item.criterion);
      throw Object.assign(
        new Error(`有 ${coverage.failed} 条完成条件未通过：${failed.join('；')}`),
        { code: 'CRITERION_FAILED', status: 400, details: { failed } },
      );
    }
  }

  // 自审自动判定：评审者即提交者时为真，不依赖调用方传入。
  const selfReview = reviewerId === submission.submitted_by ? 1 : 0;

  db.exec('BEGIN');
  try {
    const now = pick(input, 'reviewed_at', 'reviewedAt') ?? nowIso();
    db.prepare(INSERT_REVIEW).run(
      reviewId,
      submissionId,
      reviewerId,
      conclusion,
      encodeJson(criterionResults),
      reason ?? null,
      selfReview,
      now,
      pick(input, 'created_at', 'createdAt') ?? now,
    );

    const reviewEvent = {
      project_id: task.project_id,
      object_type: 'review',
      object_id: reviewId,
      actor: reviewerId,
      occurred_at: now,
      refs: [submissionId, task.task_id],
    };

    if (conclusion === 'confirm') {
      db.prepare(`UPDATE tasks SET status = 'accepted' WHERE task_id = ?`).run(task.task_id);
      const confirmedEvent = appendEvent(db, { ...reviewEvent, event_type: 'review.confirmed', reason: reason ?? null });
      enqueueFromEvent(db, confirmedEvent);
    } else if (conclusion === 'reject') {
      db.prepare(`UPDATE tasks SET status = 'rework' WHERE task_id = ?`).run(task.task_id);

      const claim = activeOwnerClaim(db, task.task_id);
      if (claim) {
        db.prepare(
          `UPDATE claims SET status = 'released', released_at = ? WHERE claim_id = ?`,
        ).run(now, claim.claim_id);
        appendEvent(db, {
          project_id: task.project_id,
          object_type: 'task',
          object_id: task.task_id,
          event_type: 'task.released',
          actor: reviewerId,
          occurred_at: now,
          reason: reason ?? '评审打回，释放认领',
          refs: [task.task_id],
        });
      }

      const rejectedEvent = appendEvent(db, { ...reviewEvent, event_type: 'review.rejected', reason: reason ?? null });
      enqueueFromEvent(db, rejectedEvent);
    } else {
      // needs_info：任务保持 submitted，等待补充信息后重新评审。
      appendEvent(db, {
        ...reviewEvent,
        event_type: 'review.needs_info',
        reason: reason ?? null,
      });
    }

    const review = getReview(db, reviewId);
    db.exec('COMMIT');
    return { ...review, coverage };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** 按 ID 查询评审；不存在返回 null。 */
export function getReview(db, reviewId) {
  return parseReview(
    db.prepare('SELECT * FROM reviews WHERE review_id = ?').get(reviewId),
  );
}

/** 列出某次提交的全部评审（历史保留，按评审时间升序）。 */
export function listReviews(db, submissionId) {
  if (!getSubmission(db, submissionId)) throw new Error(`提交不存在：${submissionId}`);
  const rows = db
    .prepare(
      `SELECT * FROM reviews WHERE submission_id = ?
       ORDER BY reviewed_at ASC, review_id ASC`,
    )
    .all(submissionId);
  return rows.map(parseReview);
}
