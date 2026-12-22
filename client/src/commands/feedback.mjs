// sap feedback：P5 真实使用反馈闭环（提交 / 列表 / 详情 / 转需求）。
// 反馈是 Center 业务记录，不写入 EntireContext；转需求是用户动作，不自动确认。
// 请求仍统一由 src/api.mjs 的 apiRequest 发出（本次改动范围不含 api.mjs）。

import { apiRequest } from '../api.mjs';
import { parseArgs, requireFlag, optionalFlag, collectFlagValues } from '../args.mjs';
import { printError } from '../format.mjs';

export const meta = {
  name: 'feedback',
  usage:
    'sap feedback --kind <bug|feature|improvement|question|praise> --title <标题> [--body <详细描述>] '
    + '[--expected <期望>] [--actual <实际>] [--steps <复现步骤>] [--project-id <id>] [--page-url <页面 URL>] '
    + '[--browser <浏览器>] [--app-version <版本>] [--severity low|normal|high|critical] '
    + '[--source cli|web|mcp|api] [--tag <标签>] [--actor-id <id>]'
    + ' ｜ sap feedback list [--project-id <id>|all] [--kind <类型>] [--status <状态>] '
    + '[--severity <级别>] [--actor-id <id>] [--q <关键词>] [--limit 20] [--offset 0]'
    + ' ｜ sap feedback show <fb_id>'
    + ' ｜ sap feedback convert <fb_id> [--project-id <id>] [--kind <类型>] [--raw-text <文本>] [--actor-id <id>]',
};

const KINDS = ['bug', 'feature', 'improvement', 'question', 'praise'];
const STATUSES = ['new', 'triaged', 'accepted', 'rejected', 'duplicate', 'implemented', 'closed'];
const SEVERITIES = ['low', 'normal', 'high', 'critical'];
const SOURCES = ['web', 'cli', 'mcp', 'api'];
const ACTIONS = new Set(['list', 'show', 'convert']);

const KIND_TEXT = { bug: '缺陷', feature: '新需求', improvement: '改进', question: '疑问', praise: '表扬' };
const STATUS_TEXT = {
  new: '新反馈',
  triaged: '已分诊',
  accepted: '已接受',
  rejected: '已拒绝',
  duplicate: '重复',
  implemented: '已实现',
  closed: '已关闭',
};
const SEVERITY_TEXT = { low: '低', normal: '中', high: '高', critical: '严重' };

const LIMIT_MAX = 50;
const OFFSET_MAX = 1000;

/** 只保留有值的字段，避免把 undefined 写进 JSON 请求体。 */
function compact(payload) {
  const result = {};
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined || value === null || value === '') continue;
    result[key] = value;
  }
  return result;
}

/** 把查询对象编码成查询串；空值与 all 项目都忽略。 */
function toQuery(query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    if (key === 'project_id' && value === 'all') continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

function oneOf(value, allowed, label) {
  if (value === undefined || value === null || value === '') return undefined;
  if (!allowed.includes(value)) {
    throw new Error(`${label} 只能是 ${allowed.join(' / ')}，收到：${value}`);
  }
  return value;
}

function atMost(value, max, label) {
  if (value === undefined || value === null) return undefined;
  const text = String(value);
  if (text.length > max) throw new Error(`${label} 最长 ${max} 字，当前 ${text.length} 字`);
  return text;
}

/** 项目旗标：--project-id 为主，兼容其他命令的 --project。 */
function projectFlag(flags) {
  return optionalFlag(flags, 'project-id') ?? optionalFlag(flags, 'project');
}

/** 主体旗标：--actor-id 为主，兼容 --actor。 */
function actorFlag(flags) {
  return optionalFlag(flags, 'actor-id') ?? optionalFlag(flags, 'actor');
}

function toInt(value, label) {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) throw new Error(`${label} 必须是非负整数，收到：${value}`);
  return num;
}

function reportError(error, err) {
  if (error && typeof error.code === 'string' && error.code) {
    err(`错误码 ${error.code}：${error.message}`);
    return;
  }
  printError(error, err);
}

function formatItem(item) {
  const status = STATUS_TEXT[item.status] || item.status || '—';
  const kind = KIND_TEXT[item.kind] || item.kind || '—';
  const project = item.project_name || item.project_id || '（无项目）';
  const who = item.actor_name || item.actor_id || '匿名';
  const link = item.linked_requirement_id ? `  →需求 ${item.linked_requirement_id}` : '';
  return `${item.feedback_id}  [${status}]  ${kind}  ${item.severity || '—'}  「${item.title}」  `
    + `${project}  ${who}  ${item.created_at || ''}${link}`;
}

function printDetail(out, feedback) {
  const status = STATUS_TEXT[feedback.status] || feedback.status || '—';
  const kind = KIND_TEXT[feedback.kind] || feedback.kind || '—';
  out(`${feedback.feedback_id}  [${status}]  ${kind}  ${feedback.title || ''}`);
  if (feedback.body) out(`  详细描述：${feedback.body}`);
  if (feedback.expected) out(`  期望：${feedback.expected}`);
  if (feedback.actual) out(`  实际：${feedback.actual}`);
  if (feedback.steps) out(`  复现步骤：${feedback.steps}`);
  const project = feedback.project_name
    ? `${feedback.project_id}（${feedback.project_name}）`
    : feedback.project_id || '（未关联项目）';
  out(`  项目：${project}`);
  const actor = feedback.actor_name
    ? `${feedback.actor_id}（${feedback.actor_name}）`
    : feedback.actor_id || '匿名';
  out(`  提交人：${actor}`);
  out(`  页面：${feedback.page_url || '—'}`);
  const client = [feedback.browser, feedback.app_version].filter(Boolean).join(' / ');
  out(`  环境：${client || '—'}`);
  const severity = SEVERITY_TEXT[feedback.severity] ? `${feedback.severity}（${SEVERITY_TEXT[feedback.severity]}）` : feedback.severity || '—';
  out(`  严重度：${severity}　来源：${feedback.source || '—'}`);
  const tags = Array.isArray(feedback.tags) ? feedback.tags : [];
  out(`  标签：${tags.length ? tags.join('、') : '—'}`);
  out(`  关联需求：${feedback.linked_requirement_id || '—'}　关联任务：${feedback.linked_task_id || '—'}`);
  if (feedback.resolution_note) out(`  处理说明：${feedback.resolution_note}`);
  out(`  创建：${feedback.created_at || '—'}　更新：${feedback.updated_at || feedback.created_at || '—'}`);
}

function printList(out, result) {
  const items = Array.isArray(result) ? result : (result && result.items) || [];
  const counts = (result && result.counts) || {};
  const total = result && typeof result.total === 'number' ? result.total : items.length;
  if (total === 0 && items.length === 0) {
    out('没有反馈');
    return;
  }
  const summary = STATUSES
    .filter((key) => typeof counts[key] === 'number')
    .map((key) => `${STATUS_TEXT[key]} ${counts[key]}`)
    .join('　');
  out(`反馈共 ${total} 条${summary ? `（${summary}）` : ''}`);
  if (items.length === 0) {
    out('  当前筛选条件下没有更多条目');
    return;
  }
  for (const item of items) out(`  ${formatItem(item)}`);
}

/** 提交反馈：POST /feedback（source 默认 cli）。 */
async function createFeedback(argv, flags, out, options) {
  const kind = oneOf(requireFlag(flags, 'kind', '<bug|feature|improvement|question|praise>'), KINDS, '--kind');
  const title = requireFlag(flags, 'title', '<标题>');
  if (title.length > 200) throw new Error(`--title 最长 200 字，当前 ${title.length} 字`);
  const body = atMost(optionalFlag(flags, 'body'), 8000, '--body');
  const steps = atMost(optionalFlag(flags, 'steps'), 4000, '--steps');
  const severity = oneOf(optionalFlag(flags, 'severity') ?? 'normal', SEVERITIES, '--severity');
  const source = oneOf(optionalFlag(flags, 'source') ?? 'cli', SOURCES, '--source');
  const tags = collectFlagValues(argv, 'tag');

  const feedback = await apiRequest('POST', '/feedback', compact({
    kind,
    title,
    body,
    expected: optionalFlag(flags, 'expected'),
    actual: optionalFlag(flags, 'actual'),
    steps,
    project_id: projectFlag(flags),
    page_url: optionalFlag(flags, 'page-url'),
    browser: optionalFlag(flags, 'browser'),
    app_version: optionalFlag(flags, 'app-version'),
    severity,
    source,
    tags,
    actor_id: actorFlag(flags),
  }), options);

  out(`反馈已提交：${feedback.feedback_id}`);
  printDetail(out, feedback);
  return 0;
}

/** 列表：GET /feedback?...，打印状态汇总与条目。 */
async function listFeedback(flags, out, options) {
  const limit = toInt(optionalFlag(flags, 'limit'), '--limit');
  const offset = toInt(optionalFlag(flags, 'offset'), '--offset');
  if (limit !== undefined && limit > LIMIT_MAX) throw new Error(`--limit 最大 ${LIMIT_MAX}，收到：${limit}`);
  if (offset !== undefined && offset > OFFSET_MAX) throw new Error(`--offset 上限 ${OFFSET_MAX}，收到：${offset}`);

  const query = {
    project_id: projectFlag(flags),
    kind: oneOf(optionalFlag(flags, 'kind'), KINDS, '--kind'),
    status: oneOf(optionalFlag(flags, 'status'), STATUSES, '--status'),
    severity: oneOf(optionalFlag(flags, 'severity'), SEVERITIES, '--severity'),
    actor_id: actorFlag(flags),
    q: optionalFlag(flags, 'q'),
    limit,
    offset,
  };

  printList(out, await apiRequest('GET', `/feedback${toQuery(query)}`, undefined, options));
  return 0;
}

/** 详情：GET /feedback/:id，打印完整内容与事件。 */
async function showFeedback(feedbackId, out, err, options) {
  if (!feedbackId) {
    err('缺少反馈 ID：sap feedback show <fb_id>');
    return 1;
  }
  const detail = await apiRequest('GET', `/feedback/${encodeURIComponent(feedbackId)}`, undefined, options);
  printDetail(out, detail);
  const events = (detail && detail.events) || [];
  if (events.length) {
    out(`事件（${events.length}）：`);
    for (const event of events) {
      const at = event.occurred_at || event.created_at || '';
      const actor = event.actor ? `　${event.actor}` : '';
      out(`  ${at}　${event.event_type || ''}${actor}`);
    }
  }
  return 0;
}

/** 转需求：POST /feedback/:id/convert，返回需求编号并回填链接。 */
async function convertFeedback(feedbackId, flags, out, err, options) {
  if (!feedbackId) {
    err('缺少反馈 ID：sap feedback convert <fb_id> [--project-id <id>]');
    return 1;
  }
  const payload = compact({
    actor_id: actorFlag(flags),
    project_id: projectFlag(flags),
    kind: oneOf(optionalFlag(flags, 'kind'), KINDS, '--kind'),
    raw_text: optionalFlag(flags, 'raw-text'),
  });
  const result = await apiRequest(
    'POST',
    `/feedback/${encodeURIComponent(feedbackId)}/convert`,
    payload,
    options,
  );
  const feedback = (result && result.feedback) || {};
  const requirement = (result && result.requirement) || {};
  const requirementId = requirement.requirement_id || requirement.requirementId || requirement.id;
  const status = STATUS_TEXT[feedback.status] || feedback.status || '—';
  out(`已转需求：${requirementId || '（Center 未返回需求编号）'}`);
  out(`  反馈：${feedback.feedback_id || feedbackId}  [${status}]`);
  if (requirement.raw_text) out(`  需求内容：${requirement.raw_text}`);
  return 0;
}

export async function run(argv, io = {}) {
  const out = io.stdout || ((line) => console.log(line));
  const err = io.stderr || ((line) => console.error(line));
  const { positionals, flags } = parseArgs(argv);
  const options = { url: io.url, env: io.env, fetchImpl: io.fetchImpl };
  const action = positionals[0];

  try {
    // 无子命令 = 提交反馈（P5-brief §5 第一行）。
    if (!action || !ACTIONS.has(action)) {
      if (action) {
        err(`未知子命令：${action}（可用：list / show / convert；不带子命令即提交反馈）`);
        return 1;
      }
      return await createFeedback(argv, flags, out, options);
    }
    if (action === 'list') return await listFeedback(flags, out, options);
    if (action === 'show') return await showFeedback(positionals[1], out, err, options);
    return await convertFeedback(positionals[1], flags, out, err, options);
  } catch (error) {
    reportError(error, err);
    return 1;
  }
}
