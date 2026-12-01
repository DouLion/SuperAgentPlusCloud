// sap review：按完成条件逐项评审提交（确认/打回/待补充）。

import { api } from '../api.mjs';
import { parseArgs, requireFlag, optionalFlag, collectFlagValues } from '../args.mjs';
import { REVIEW_CONCLUSIONS } from '../limits.mjs';
import { printError } from '../format.mjs';

export const meta = {
  name: 'review',
  usage:
    'sap review --submission <sub_id> --reviewer <reviewer_id> --conclusion <confirm|reject|needs_info> '
    + '[--criterion "条件|结果|证据"] [--criterion "条件=结果"] [--ran "条件=命令"] [--reason ...]',
};

/**
 * 解析逐条评审：
 * - "条件|结果|证据"（推荐，证据可空）
 * - "条件=结果"（兼容旧写法）
 */
function parseCriterion(raw, index) {
  const position = `第 ${index + 1} 项`;
  if (raw.includes('|')) {
    const [criterion, result, evidence] = raw.split('|').map((one) => one.trim());
    if (!criterion || !result) {
      throw new Error(`--criterion ${position} 格式应为 "条件|结果|证据"，当前为：${raw}`);
    }
    return { criterion, result, evidence: evidence ?? '' };
  }
  const eq = raw.indexOf('=');
  if (eq <= 0 || eq === raw.length - 1) {
    throw new Error(`--criterion ${position} 格式应为 "条件|结果|证据" 或 "条件=结果"，当前为：${raw}`);
  }
  return {
    criterion: raw.slice(0, eq).trim(),
    result: raw.slice(eq + 1).trim(),
    evidence: 'CLI 未提供独立证据',
  };
}

/** 解析 "条件=命令" 形式的实际执行命令。 */
function parseRan(raw, index) {
  const eq = raw.indexOf('=');
  if (eq <= 0 || eq === raw.length - 1) {
    throw new Error(`--ran 第 ${index + 1} 项格式应为 "条件=命令"，当前为：${raw}`);
  }
  return { criterion: raw.slice(0, eq).trim(), run: raw.slice(eq + 1).trim() };
}

/**
 * @param {string[]} argv
 * @param {object} [io] { stdout, stderr }
 * @returns {Promise<number>} 退出码
 */
export async function run(argv, io = {}) {
  const out = io.stdout || ((line) => console.log(line));
  const err = io.stderr || ((line) => console.error(line));

  const { flags } = parseArgs(argv);
  const rawCriteria = collectFlagValues(argv, 'criterion');
  const reason = optionalFlag(flags, 'reason');

  let submissionId;
  let reviewerId;
  let conclusion;
  try {
    submissionId = requireFlag(flags, 'submission', '<sub_id>');
    reviewerId = requireFlag(flags, 'reviewer', '<reviewer_id>');
    conclusion = requireFlag(flags, 'conclusion', '<结论>');
  } catch (error) {
    printError(error, err);
    err(`用法：${meta.usage}`);
    return 1;
  }

  if (!REVIEW_CONCLUSIONS.includes(conclusion)) {
    err(`--conclusion 只能是 ${REVIEW_CONCLUSIONS.join(' / ')}，当前为：${conclusion}`);
    return 1;
  }
  if (conclusion === 'confirm' && rawCriteria.length === 0) {
    err('结论为 confirm 时必须提供至少一个 --criterion "条件=结果"');
    err(`用法：${meta.usage}`);
    return 1;
  }
  if (conclusion === 'reject' && reason === undefined) {
    err('结论为 reject 时必须提供 --reason，说明未满足的条件或缺少的证据');
    err(`用法：${meta.usage}`);
    return 1;
  }

  let criterionResults;
  try {
    criterionResults = rawCriteria.map(parseCriterion);
    const ranList = collectFlagValues(argv, 'ran').map(parseRan);
    for (const ran of ranList) {
      const hit = criterionResults.find((item) => item.criterion === ran.criterion);
      if (!hit) {
        throw new Error(`--ran 引用了不存在的条件：${ran.criterion}`);
      }
      hit.ran = ran.run;
    }
  } catch (error) {
    printError(error, err);
    err(`用法：${meta.usage}`);
    return 1;
  }

  try {
    const options = { url: io.url, env: io.env, fetchImpl: io.fetchImpl };
    const review = await api.createReview(submissionId, {
      reviewer_id: reviewerId,
      conclusion,
      criterion_results: criterionResults,
      reason,
    }, options);

    out(`评审已记录：${review.review_id}`);
    out(
      `提交：${submissionId}　结论：${review.conclusion}　自审：${review.self_review ? '是' : '否'}`,
    );
    out(`评审时间：${review.reviewed_at}`);
    if (review.coverage) {
      const { total, passed, failed, uncovered } = review.coverage;
      out(`完成条件：${total} 条，通过 ${passed}，未通过 ${failed}，未覆盖 ${uncovered.length}`);
    }
    if (review.reason) out(`理由：${review.reason}`);
    return 0;
  } catch (error) {
    // 服务端错误原样透出，便于使用者判断是冲突还是校验失败。
    printError(error, err);
    return 1;
  }
}
