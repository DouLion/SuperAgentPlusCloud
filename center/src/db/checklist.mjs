// 完成条件与逐项评审的归一化（按块验收）。
// done_when 支持两种写法：纯文本，或带可执行检查的对象；读取时统一返回对象形态。
// Center 只记录命令，不执行命令：run 是给人（或边缘 AI）执行的，结果由评审记录。

import { codedError } from './json.mjs';

const CHECK_KINDS = ['manual', 'command'];

/** 通过类写法归一为 pass，其余一律 fail。 */
const PASS_WORDS = ['pass', 'ok', 'passed', '通过', '已通过', '是'];

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeCheck(check) {
  if (check === undefined || check === null) return { kind: 'manual' };
  if (typeof check !== 'object' || Array.isArray(check)) {
    throw codedError('DONE_WHEN_INVALID', 'done_when 的 check 必须是对象', 400);
  }
  const kind = text(check.kind) || 'manual';
  if (!CHECK_KINDS.includes(kind)) {
    throw codedError('DONE_WHEN_INVALID', `done_when 的 check.kind 只能是 ${CHECK_KINDS.join(' / ')}`, 400);
  }
  if (kind === 'manual') return { kind };
  const run = text(check.run);
  if (!run) {
    throw codedError('DONE_WHEN_INVALID', 'check.kind 为 command 时必须提供非空的 run', 400);
  }
  return { kind, run };
}

/** 归一化单条完成条件；不合法时抛 DONE_WHEN_INVALID。 */
export function normalizeDoneWhenItem(item, index = 0) {
  const position = `第 ${index + 1} 条完成条件`;
  if (typeof item === 'string') {
    const value = item.trim();
    if (!value) throw codedError('DONE_WHEN_INVALID', `${position}不能为空`, 400);
    return { text: value, check: { kind: 'manual' } };
  }
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    throw codedError('DONE_WHEN_INVALID', `${position}必须是字符串或对象`, 400);
  }
  const value = text(item.text);
  if (!value) throw codedError('DONE_WHEN_INVALID', `${position}缺少 text`, 400);
  return { text: value, check: normalizeCheck(item.check) };
}

/** 归一化整个 done_when 数组；必须是非空数组。 */
export function normalizeDoneWhen(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw codedError('DONE_WHEN_INVALID', '缺少必填字段：done_when（必须是非空数组）', 400);
  }
  const list = value.map((item, index) => normalizeDoneWhenItem(item, index));
  const seen = new Set();
  for (const item of list) {
    if (seen.has(item.text)) {
      throw codedError('DONE_WHEN_INVALID', `完成条件重复：${item.text}`, 400);
    }
    seen.add(item.text);
  }
  return list;
}

/** 只取文本，供评审覆盖比较。 */
export function doneWhenTexts(doneWhen) {
  return (Array.isArray(doneWhen) ? doneWhen : [])
    .map((item) => (typeof item === 'string' ? item.trim() : text(item?.text)))
    .filter(Boolean);
}

/** 把「通过 / pass / ok / 通过」统一成 pass，其它一律 fail。 */
export function normalizeResult(raw) {
  const value = String(raw ?? '').trim().toLowerCase();
  return PASS_WORDS.includes(value) ? 'pass' : 'fail';
}

/** 判断本条评审是否通过。 */
export function isPassed(raw) {
  return normalizeResult(raw) === 'pass';
}

/**
 * 计算覆盖情况。
 * @param {Array} doneWhen 任务的完成条件
 * @param {Array} criterionResults 评审给出的逐项结果
 * @returns {{total:number, passed:number, failed:number, uncovered:string[], unknown:string[]}}
 */
export function coverageOf(doneWhen, criterionResults) {
  const texts = doneWhenTexts(doneWhen);
  const known = new Set(texts);
  const results = Array.isArray(criterionResults) ? criterionResults : [];

  const unknown = [];
  const covered = new Set();
  let passed = 0;
  let failed = 0;

  for (const item of results) {
    const criterion = text(item?.criterion);
    if (!known.has(criterion)) {
      unknown.push(criterion);
      continue;
    }
    covered.add(criterion);
    if (isPassed(item.result)) passed += 1;
    else failed += 1;
  }

  const uncovered = texts.filter((one) => !covered.has(one));
  return { total: texts.length, passed, failed, uncovered, unknown };
}
