// sap task：任务级附加动作（G 枝）——关联外部事实、查看事实。
// 只记录证据关联，不改变任务状态。

import { api } from '../api.mjs';
import { collectFlagValues, parseArgs, requireFlag } from '../args.mjs';
import { printError } from '../format.mjs';

export const meta = {
  name: 'task',
  usage: 'sap task add --project <prj_id> --purpose <目标> --done-when <条件> '
    + '[--check "条件=命令"] [--serves <item_id> ...] [--question <qst_id>] '
    + '[--concern data_source|processing|presentation|acceptance|integration|other] '
    + '[--allow "路径glob" ...] [--scope ...] [--non-scope ...] [--by <名字>] ｜ '
    + 'sap task link-facts --task <task_id> --fact <fact_id> [--fact ...] [--by <名字>] ｜ '
    + 'sap task facts --task <task_id>',
};

/** 解析 "条件=命令"：把对应完成条件标记为命令检查。 */
function applyCheck(doneWhen, raw, index) {
  const eq = raw.indexOf('=');
  if (eq <= 0 || eq === raw.length - 1) {
    throw new Error(`--check 第 ${index + 1} 项格式应为 "条件=命令"，当前为：${raw}`);
  }
  const text = raw.slice(0, eq).trim();
  const run = raw.slice(eq + 1).trim();
  const hit = doneWhen.find((item) => item.text === text);
  if (!hit) throw new Error(`--check 引用了不存在的完成条件：${text}`);
  hit.check = { kind: 'command', run };
}

export async function run(argv, io = {}) {
  const out = io.stdout || console.log;
  const err = io.stderr || console.error;
  const [sub, ...rest] = argv;
  const { flags } = parseArgs(rest);
  const options = { url: io.url, env: io.env, fetchImpl: io.fetchImpl };

  try {
    if (sub === 'add') {
      const texts = collectFlagValues(rest, 'done-when');
      if (!texts.length) {
        err('缺少 --done-when <条件>（可重复）');
        return 1;
      }
      const doneWhen = texts.map((text) => ({ text: text.trim(), check: { kind: 'manual' } }));
      collectFlagValues(rest, 'check').forEach((raw, index) => applyCheck(doneWhen, raw, index));

      const task = await api.createTask({
        project_id: requireFlag(flags, 'project'),
        purpose: requireFlag(flags, 'purpose'),
        done_when: doneWhen,
        serves_item_ids: collectFlagValues(rest, 'serves'),
        related_question_id: flags.question,
        allowed_paths: collectFlagValues(rest, 'allow'),
        concern: flags.concern,
        scope: flags.scope,
        non_scope: flags['non-scope'],
        created_by: flags.by,
      }, options);

      out(`任务已创建：${task.task_id}　状态：${task.status}`);
      out(`目标：${task.purpose}`);
      out('完成条件：');
      for (const item of task.done_when) {
        const how = item.check.kind === 'command' ? `命令 ${item.check.run}` : '手动';
        out(`  - ${item.text}（${how}）`);
      }
      if ((task.allowed_paths || []).length) out(`允许改动：${task.allowed_paths.join('，')}`);
      return 0;
    }

    if (sub === 'link-facts') {
      const factIds = collectFlagValues(rest, 'fact');
      if (!factIds.length) {
        err('缺少 --fact <fact_id>（可重复）');
        return 1;
      }
      const result = await api.linkTaskFacts(requireFlag(flags, 'task'), {
        fact_ids: factIds,
        linked_by: flags.by,
      }, options);
      out(`已关联 ${result.facts.length} 条事实到任务 ${result.task_id}`);
      out(result.note);
      return 0;
    }

    if (sub === 'facts') {
      const result = await api.listTaskFacts(requireFlag(flags, 'task'), options);
      if (!result.facts.length) {
        out('该任务还没有关联的外部事实');
        return 0;
      }
      result.facts.forEach((fact) => out(
        `${fact.fact_id}  ${fact.source}/${fact.kind}  ${fact.external_id}`,
      ));
      out(result.note);
      return 0;
    }

    err(`用法：${meta.usage}`);
    return 1;
  } catch (error) {
    printError(error, err);
    return 1;
  }
}
