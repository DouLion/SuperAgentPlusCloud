// sap quick：低影响快速改动，一条命令走完需求→评估→决定→任务。
// 只允许 bug / optimization / feature / other；direction/constraint 返回 422；固定 L4。
// --project 可省略：client/src/api.mjs 会用 sap.project.json 的 project_id 补齐（Q7）。

import { api, defaultProjectId } from '../api.mjs';
import { parseArgs, requireFlag, optionalFlag, collectFlagValues } from '../args.mjs';
import { printError } from '../format.mjs';

export const meta = {
  name: 'quick',
  usage:
    'sap quick [--project <id>] --title <标题> --kind bug|optimization|feature|other --actor <actor_id> '
    + '--item <item_id> [--item ...] --done-when <完成条件> [--done-when ...] '
    + '[--description ...] [--scope ...] [--non-scope ...]',
};

const KINDS = ['bug', 'optimization', 'feature', 'other'];

/**
 * @param {string[]} argv
 * @param {object} [io] { stdout, stderr }
 * @returns {Promise<number>} 退出码
 */
export async function run(argv, io = {}) {
  const out = io.stdout || ((line) => console.log(line));
  const err = io.stderr || ((line) => console.error(line));

  const { flags } = parseArgs(argv);
  let title;
  let actorId;
  let kind;
  try {
    title = requireFlag(flags, 'title', '<标题>');
    actorId = requireFlag(flags, 'actor', '<actor_id>');
    kind = requireFlag(flags, 'kind', 'bug|optimization|feature|other');
  } catch (error) {
    printError(error, err);
    err(`用法：${meta.usage}`);
    return 1;
  }

  const projectId = optionalFlag(flags, 'project');
  if (!projectId && !defaultProjectId()) {
    err('缺少 --project <id>，且 sap.project.json 未关联 Center 项目（可用 init:project --id 关联）');
    return 1;
  }

  if (!KINDS.includes(kind)) {
    err(`--kind 只能是 ${KINDS.join(' / ')}，当前为：${kind}`);
    return 1;
  }

  const servesItemIds = collectFlagValues(argv, 'item');
  if (servesItemIds.length === 0) {
    err('缺少 --item <item_id>（快速改动必须关联 active 的主干条目）');
    return 1;
  }

  const doneWhen = collectFlagValues(argv, 'done-when');
  if (doneWhen.length === 0) {
    err('缺少 --done-when <完成条件>');
    return 1;
  }

  try {
    const result = await api.createQuickChange({
      project_id: projectId,
      title,
      description: optionalFlag(flags, 'description'),
      kind,
      actor_id: actorId,
      serves_item_ids: servesItemIds,
      done_when: doneWhen,
      scope: optionalFlag(flags, 'scope'),
      non_scope: optionalFlag(flags, 'non-scope'),
    });

    const { requirement, assessment, decision, task } = result;
    out('快速改动已创建（低影响快速通道，不替代正式评估）：');
    out(`  需求：${requirement.requirement_id}　状态：${requirement.status}`);
    out(`  评估：${assessment.assessment_id}　等级：${assessment.assessed_level}`);
    out(`  决定：${decision.decision_id}　结论：${decision.conclusion}　理由：${decision.reason}`);
    out(`  任务：${task.task_id}　状态：${task.status}`);
    return 0;
  } catch (error) {
    printError(error, err);
    return 1;
  }
}
