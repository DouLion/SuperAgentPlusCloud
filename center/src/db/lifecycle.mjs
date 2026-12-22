// P15 立项 / 发布 / 故障（第三刀）。
// 设计原则：入口和记录都要有，但不强制闭环；缺上游产物不阻塞下游。

import { appendEvent } from './events.mjs';
import { getProject } from './projects.mjs';
import { codedError, decodeJson, encodeJson, newId, nowIso, pick } from './json.mjs';

function requireProject(db, projectId) {
  if (!projectId) throw codedError('PROJECT_REQUIRED', '缺少必填字段：project_id', 400);
  const project = getProject(db, projectId);
  if (!project) throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  return project;
}

function parseRow(row, jsonFields) {
  if (!row) return null;
  const parsed = { ...row };
  for (const field of jsonFields) parsed[field] = decodeJson(row[field], []);
  return parsed;
}

function normalizeStringList(value, field, { required = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw codedError(`${field}_REQUIRED`, `${field} 不能为空`, 400);
    return [];
  }
  if (typeof value === 'string') return [value.trim()].filter(Boolean);
  if (!Array.isArray(value)) {
    throw codedError(`${field}_INVALID`, `${field} 必须是数组`, 400);
  }
  return value.map((item) => String(item).trim()).filter(Boolean);
}

// ---------------------------------------------------------------------------
// 立项
// ---------------------------------------------------------------------------

const INITIATION_JSON = ['goals', 'non_goals', 'stakeholders', 'constraints', 'success_criteria', 'source_refs'];

export function getInitiation(db, projectId) {
  const row = db.prepare('SELECT * FROM project_initiations WHERE project_id = ?')
    .get(projectId);
  return parseRow(row, INITIATION_JSON);
}

/**
 * 创建或更新立项记录。不强制闭环：draft 状态即可用于后续开发。
 * @returns {object} 立项行
 */
export function saveInitiation(db, input = {}) {
  const projectId = pick(input, 'project_id', 'projectId');
  requireProject(db, projectId);
  const now = nowIso();
  const existing = getInitiation(db, projectId);
  const id = existing?.initiation_id ?? newId('ini');
  const status = pick(input, 'status') ?? existing?.status ?? 'draft';
  if (!['draft', 'confirmed', 'superseded', 'dropped'].includes(status)) {
    throw codedError('INITIATION_STATUS_INVALID', `非法的立项状态：${status}`, 400);
  }
  const patch = {
    background: pick(input, 'background'),
    goals: normalizeStringList(pick(input, 'goals'), 'goals'),
    non_goals: normalizeStringList(pick(input, 'non_goals', 'nonGoals'), 'non_goals'),
    stakeholders: normalizeStringList(pick(input, 'stakeholders'), 'stakeholders'),
    scope_summary: pick(input, 'scope_summary', 'scopeSummary'),
    constraints: normalizeStringList(pick(input, 'constraints'), 'constraints'),
    success_criteria: normalizeStringList(pick(input, 'success_criteria', 'successCriteria'), 'success_criteria'),
    domain_notes: pick(input, 'domain_notes', 'domainNotes'),
    source_refs: normalizeStringList(pick(input, 'source_refs', 'sourceRefs'), 'source_refs'),
  };
  const actor = pick(input, 'created_by', 'createdBy') ?? 'system';

  if (existing) {
    db.prepare(`UPDATE project_initiations SET
      background = COALESCE(?, background),
      goals = ?, non_goals = ?, stakeholders = ?, scope_summary = COALESCE(?, scope_summary),
      constraints = ?, success_criteria = ?, domain_notes = COALESCE(?, domain_notes),
      source_refs = ?, status = ?, updated_at = ?,
      confirmed_at = CASE WHEN ? = 'confirmed' THEN COALESCE(confirmed_at, ?) ELSE confirmed_at END,
      confirmed_by = CASE WHEN ? = 'confirmed' THEN COALESCE(confirmed_by, ?) ELSE confirmed_by END
      WHERE initiation_id = ?`).run(
      patch.background ?? null, encodeJson(patch.goals), encodeJson(patch.non_goals),
      encodeJson(patch.stakeholders), patch.scope_summary ?? null,
      encodeJson(patch.constraints), encodeJson(patch.success_criteria), patch.domain_notes ?? null,
      encodeJson(patch.source_refs), status, now, status, now, status, actor, id,
    );
  } else {
    db.prepare(`INSERT INTO project_initiations (
      initiation_id, project_id, background, goals, non_goals, stakeholders, scope_summary,
      constraints, success_criteria, domain_notes, status, source_refs,
      created_at, created_by, updated_at, confirmed_at, confirmed_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, projectId, patch.background ?? null, encodeJson(patch.goals), encodeJson(patch.non_goals),
      encodeJson(patch.stakeholders), patch.scope_summary ?? null,
      encodeJson(patch.constraints), encodeJson(patch.success_criteria), patch.domain_notes ?? null,
      status, encodeJson(patch.source_refs), now, actor, now,
      status === 'confirmed' ? now : null, status === 'confirmed' ? actor : null,
    );
  }

  appendEvent(db, {
    project_id: projectId,
    object_type: 'project_initiation',
    object_id: id,
    event_type: existing ? 'initiation.updated' : 'initiation.created',
    actor,
    occurred_at: now,
    reason: `立项记录${existing ? '更新' : '创建'}：${patch.goals.length} 个目标`,
    refs: [],
  });

  return getInitiation(db, projectId);
}

// ---------------------------------------------------------------------------
// 发布
// ---------------------------------------------------------------------------

const RELEASE_JSON = ['environments', 'changed_files', 'related_task_ids', 'artifact_refs'];
const RELEASE_STATUSES = ['planned', 'released', 'rolled_back', 'cancelled'];

export function listReleases(db, projectId) {
  requireProject(db, projectId);
  return db.prepare('SELECT * FROM releases WHERE project_id = ? ORDER BY created_at DESC')
    .all(projectId).map((row) => parseRow(row, RELEASE_JSON));
}

export function getRelease(db, releaseId) {
  return parseRow(db.prepare('SELECT * FROM releases WHERE release_id = ?').get(releaseId), RELEASE_JSON);
}

export function createRelease(db, input = {}) {
  const projectId = pick(input, 'project_id', 'projectId');
  requireProject(db, projectId);
  const version = String(pick(input, 'version') ?? '').trim();
  if (!version) throw codedError('RELEASE_VERSION_REQUIRED', 'version 不能为空', 400);
  const duplicate = db.prepare('SELECT 1 FROM releases WHERE project_id = ? AND version = ?')
    .get(projectId, version);
  if (duplicate) throw codedError('RELEASE_VERSION_DUPLICATED', `版本已存在：${version}`, 409);
  const status = pick(input, 'status') ?? 'planned';
  if (!RELEASE_STATUSES.includes(status)) {
    throw codedError('RELEASE_STATUS_INVALID', `非法的发布状态：${status}`, 400);
  }
  const id = pick(input, 'release_id', 'releaseId') ?? newId('rel');
  const now = nowIso();
  const released = status === 'released';
  db.prepare(`INSERT INTO releases (
    release_id, project_id, version, title, status, release_notes, environments,
    changed_files, related_task_ids, artifact_refs, released_at, released_by,
    rolled_back_at, rollback_reason, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`).run(
    id, projectId, version, pick(input, 'title') ?? null, status,
    pick(input, 'release_notes', 'releaseNotes') ?? null,
    encodeJson(normalizeStringList(pick(input, 'environments'), 'environments')),
    encodeJson(normalizeStringList(pick(input, 'changed_files', 'changedFiles'), 'changed_files')),
    encodeJson(normalizeStringList(pick(input, 'related_task_ids', 'relatedTaskIds'), 'related_task_ids')),
    encodeJson(normalizeStringList(pick(input, 'artifact_refs', 'artifactRefs'), 'artifact_refs')),
    released ? now : null, released ? (pick(input, 'released_by', 'releasedBy') ?? 'system') : null,
    now, now,
  );
  appendEvent(db, {
    project_id: projectId, object_type: 'release', object_id: id,
    event_type: released ? 'release.released' : 'release.planned',
    actor: pick(input, 'actor') ?? 'system', occurred_at: now,
    reason: `版本 ${version}${released ? ' 已发布' : ' 已计划'}`, refs: [],
  });
  return getRelease(db, id);
}

export function updateReleaseStatus(db, releaseId, input = {}) {
  const existing = getRelease(db, releaseId);
  if (!existing) throw codedError('RELEASE_NOT_FOUND', `发布不存在：${releaseId}`, 404);
  const status = pick(input, 'status');
  if (!RELEASE_STATUSES.includes(status)) {
    throw codedError('RELEASE_STATUS_INVALID', `非法的发布状态：${status}`, 400);
  }
  const now = nowIso();
  const actor = pick(input, 'actor') ?? 'system';
  db.prepare(`UPDATE releases SET status = ?, updated_at = ?,
    released_at = CASE WHEN ? = 'released' THEN COALESCE(released_at, ?) ELSE released_at END,
    released_by = CASE WHEN ? = 'released' THEN COALESCE(released_by, ?) ELSE released_by END,
    rolled_back_at = CASE WHEN ? = 'rolled_back' THEN ? ELSE rolled_back_at END,
    rollback_reason = CASE WHEN ? = 'rolled_back' THEN ? ELSE rollback_reason END
    WHERE release_id = ?`).run(
    status, now, status, now, status, actor, status, now, status,
    pick(input, 'reason') ?? null, releaseId,
  );
  appendEvent(db, {
    project_id: existing.project_id, object_type: 'release', object_id: releaseId,
    event_type: `release.${status}`, actor, occurred_at: now,
    reason: pick(input, 'reason') ?? `状态改为 ${status}`, refs: [],
  });
  return getRelease(db, releaseId);
}

// ---------------------------------------------------------------------------
// 故障
// ---------------------------------------------------------------------------

const INCIDENT_JSON = ['timeline', 'related_task_ids'];
const INCIDENT_SEVERITIES = ['critical', 'major', 'minor', 'trivial'];
const INCIDENT_STATUSES = ['open', 'investigating', 'mitigated', 'resolved', 'closed'];

export function listIncidents(db, query = {}) {
  const projectId = pick(query, 'project_id', 'projectId');
  const status = pick(query, 'status');
  const where = [];
  const params = [];
  if (projectId) { where.push('project_id = ?'); params.push(projectId); }
  if (status) { where.push('status = ?'); params.push(status); }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return db.prepare(`SELECT * FROM incidents ${clause}
    ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'major' THEN 1 WHEN 'minor' THEN 2 ELSE 3 END,
      created_at DESC`).all(...params).map((row) => parseRow(row, INCIDENT_JSON));
}

export function getIncident(db, incidentId) {
  return parseRow(db.prepare('SELECT * FROM incidents WHERE incident_id = ?').get(incidentId), INCIDENT_JSON);
}

export function createIncident(db, input = {}) {
  const projectId = pick(input, 'project_id', 'projectId');
  requireProject(db, projectId);
  const title = String(pick(input, 'title') ?? '').trim();
  if (!title) throw codedError('INCIDENT_TITLE_REQUIRED', 'title 不能为空', 400);
  const severity = pick(input, 'severity') ?? 'minor';
  if (!INCIDENT_SEVERITIES.includes(severity)) {
    throw codedError('INCIDENT_SEVERITY_INVALID', `非法的故障等级：${severity}`, 400);
  }
  const id = pick(input, 'incident_id', 'incidentId') ?? newId('inc');
  const now = nowIso();
  const reportedAt = pick(input, 'reported_at', 'reportedAt') ?? now;
  db.prepare(`INSERT INTO incidents (
    incident_id, project_id, title, severity, status, impact, root_cause, mitigation,
    timeline, related_task_ids, related_requirement_id, reported_by, reported_at,
    resolved_at, resolved_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, 'open', ?, NULL, NULL, '[]', ?, ?, ?, ?, NULL, NULL, ?, ?)`).run(
    id, projectId, title, severity, pick(input, 'impact') ?? null,
    encodeJson(normalizeStringList(pick(input, 'related_task_ids', 'relatedTaskIds'), 'related_task_ids')),
    pick(input, 'related_requirement_id', 'relatedRequirementId') ?? null,
    pick(input, 'reported_by', 'reportedBy') ?? 'system', reportedAt, now, now,
  );
  appendEvent(db, {
    project_id: projectId, object_type: 'incident', object_id: id,
    event_type: 'incident.created', actor: pick(input, 'actor') ?? 'system',
    occurred_at: reportedAt, reason: `故障登记：${title}`, refs: [],
  });
  return getIncident(db, id);
}

export function updateIncident(db, incidentId, input = {}) {
  const existing = getIncident(db, incidentId);
  if (!existing) throw codedError('INCIDENT_NOT_FOUND', `故障不存在：${incidentId}`, 404);
  const status = pick(input, 'status') ?? existing.status;
  if (!INCIDENT_STATUSES.includes(status)) {
    throw codedError('INCIDENT_STATUS_INVALID', `非法的故障状态：${status}`, 400);
  }
  const now = nowIso();
  const resolved = status === 'resolved' || status === 'closed';
  const timeline = existing.timeline ?? [];
  const note = pick(input, 'note');
  if (note) timeline.push({ at: now, text: String(note), actor: pick(input, 'actor') ?? 'system' });
  db.prepare(`UPDATE incidents SET status = ?, impact = COALESCE(?, impact),
    root_cause = COALESCE(?, root_cause), mitigation = COALESCE(?, mitigation),
    timeline = ?, updated_at = ?,
    resolved_at = CASE WHEN ? THEN COALESCE(resolved_at, ?) ELSE resolved_at END,
    resolved_by = CASE WHEN ? THEN COALESCE(resolved_by, ?) ELSE resolved_by END
    WHERE incident_id = ?`).run(
    status, pick(input, 'impact') ?? null, pick(input, 'root_cause', 'rootCause') ?? null,
    pick(input, 'mitigation') ?? null, encodeJson(timeline), now,
    resolved ? 1 : 0, now, resolved ? 1 : 0, pick(input, 'actor') ?? 'system', incidentId,
  );
  appendEvent(db, {
    project_id: existing.project_id, object_type: 'incident', object_id: incidentId,
    event_type: 'incident.updated', actor: pick(input, 'actor') ?? 'system',
    occurred_at: now, reason: `状态改为 ${status}${note ? `：${note}` : ''}`, refs: [],
  });
  return getIncident(db, incidentId);
}

/** 运维总览：未关闭故障 + 最近发布。 */
export function buildOpsOverview(db, query = {}) {
  const projectId = pick(query, 'project_id', 'projectId');
  requireProject(db, projectId);
  const incidents = listIncidents(db, { project_id: projectId });
  const releases = listReleases(db, projectId);
  return {
    generated_at: nowIso(),
    project_id: projectId,
    incidents: {
      total: incidents.length,
      open: incidents.filter((one) => !['resolved', 'closed'].includes(one.status)).length,
      by_severity: INCIDENT_SEVERITIES.map((severity) => ({
        severity,
        count: incidents.filter((one) => one.severity === severity).length,
      })),
      items: incidents.slice(0, 20),
    },
    releases: {
      total: releases.length,
      latest: releases[0] ?? null,
      items: releases.slice(0, 20),
    },
  };
}
