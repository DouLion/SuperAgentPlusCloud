// sap deliver：登记任务成果提交（commit 引用、自测证据与已知缺口）。

import { api } from '../api.mjs';
import { parseArgs, requireFlag, optionalFlag, collectFlagValues } from '../args.mjs';
import { formatCommitRef, printError } from '../format.mjs';

export const meta = {
  name: 'deliver',
  usage:
    'sap deliver --task <task_id> --worker <worker_id> --commit <repo@hash> [--check-result "条件=结果"] '
    + '[--changed "路径" ...] [--summary ...] [--self-test ...] [--gap ...] [--resolve-question]',
};

/** 解析 "条件=结果" 形式的自测结果。 */
function parseCheckResult(raw, index) {
  const eq = raw.indexOf('=');
  if (eq <= 0 || eq === raw.length - 1) {
    throw new Error(`--check-result 第 ${index + 1} 项格式应为 "条件=结果"，当前为：${raw}`);
  }
  return { criterion: raw.slice(0, eq).trim(), result: raw.slice(eq + 1).trim(), evidence: '' };
}

/** 解析 repo@hash 形式的 commit 引用为结构化对象。 */
function parseCommitRef(raw, index) {
  const at = raw.indexOf('@');
  if (at <= 0 || at === raw.length - 1) {
    throw new Error(`--commit 第 ${index + 1} 项格式应为 repo@hash，当前为：${raw}`);
  }
  return { repo: raw.slice(0, at), hash: raw.slice(at + 1) };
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
  const options = { url: io.url, env: io.env, fetchImpl: io.fetchImpl };
  const rawCommits = collectFlagValues(argv, 'commit');
  const gaps = collectFlagValues(argv, 'gap');

  let taskId;
  let workerId;
  try {
    taskId = requireFlag(flags, 'task', '<task_id>');
    workerId = requireFlag(flags, 'worker', '<worker_id>');
  } catch (error) {
    printError(error, err);
    err(`用法：${meta.usage}`);
    return 1;
  }

  if (rawCommits.length === 0) {
    err('缺少 --commit <repo@hash>：至少需要一个 commit 引用');
    err(`用法：${meta.usage}`);
    return 1;
  }

  let commitRefs;
  try {
    commitRefs = rawCommits.map(parseCommitRef);
  } catch (error) {
    printError(error, err);
    err(`用法：${meta.usage}`);
    return 1;
  }

  let checkResults;
  try {
    checkResults = collectFlagValues(argv, 'check-result').map(parseCheckResult);
  } catch (error) {
    printError(error, err);
    err(`用法：${meta.usage}`);
    return 1;
  }

  try {
    const fencingRaw = optionalFlag(flags, 'fencing');
    const submission = await api.createSubmission(taskId, {
      commit_refs: commitRefs,
      // 未显式给出摘要时给出可读默认值，便于快速登记。
      summary: optionalFlag(flags, 'summary') ?? `任务 ${taskId} 的成果提交`,
      self_test: optionalFlag(flags, 'self-test'),
      known_gaps: gaps,
      check_results: checkResults,
      changed_files: collectFlagValues(argv, 'changed'),
      submitted_by: workerId,
      claim_id: optionalFlag(flags, 'claim'),
      fencing_token: fencingRaw === undefined ? undefined : Number(fencingRaw),
      // 探索任务交付时顺手回答关联的待决问题。
      resolve_question: flags['resolve-question'] === true || flags['resolve-question'] === 'true',
    }, options);

    out(`提交已登记：${submission.submission_id}`);
    out(`任务：${taskId}　提交人：${submission.submitted_by}`);
    const boundary = submission.boundary;
    if (boundary) {
      const changedCount = (boundary.changed || []).length;
      if (boundary.status === 'undeclared') out(`边界：未声明（改动 ${changedCount} 个文件）`);
      else if (boundary.status === 'ok') out(`边界：在范围内（改动 ${changedCount} 个文件）`);
      else {
        out(`边界：越界 ${boundary.outside.length} 个文件`);
        for (const file of boundary.outside.slice(0, 10)) out(`  ! ${file}`);
      }
    }
    if (submission.contribution) {
      out('说明：本次为协作者贡献，任务状态由 owner 提交时推进。');
    }
    out('commit 引用：');
    for (const ref of submission.commit_refs) {
      out(`  - ${formatCommitRef(ref)}`);
    }
    if (submission.summary) out(`摘要：${submission.summary}`);
    if (submission.self_test) out(`自测：${submission.self_test}`);
    if (submission.known_gaps.length > 0) {
      out(`已知缺口：${submission.known_gaps.join('；')}`);
    }
    if (flags['resolve-question']) out('关联的待决问题已标记为解决。');
    return 0;
  } catch (error) {
    // 服务端错误（如 SUBMISSION_NOT_ALLOWED）原样透出。
    printError(error, err);
    return 1;
  }
}
