// sap requirement：在终端里提需求、查需求。
//
// 页面上提需求要开浏览器，而巡检、开会记录、修 Bug 时往往已经在终端里；
// 这条命令让「加需求」不必绕回页面。项目可以用 ID，也可以直接写项目名称。

import { api } from '../api.mjs';
import { parseArgs, requireFlag, optionalFlag } from '../args.mjs';
import { LEVELS } from '../limits.mjs';
import { printError } from '../format.mjs';

export const meta = {
  name: 'requirement',
  usage:
    'sap requirement create --project <项目ID|名称> --text <原文> '
    + '[--kind issue|improvement|change] [--level L0..L4] [--reason ...] [--source ...] [--author <名字>] ｜ '
    + 'sap requirement list --project <项目ID|名称> [--status <状态>] [--kind <类型>] '
    + '[--q <关键词>] [--author <名字>] [--limit 20]',
};

const KINDS = ['issue', 'improvement', 'change'];
const KIND_TEXT = { issue: '问题', improvement: '改进', change: '变更' };
const STATUS_TEXT = {
  submitted: '待评估',
  needs_info: '待补充',
  assessed: '已评估',
  accepted: '已接受',
  rejected: '已拒绝',
  cancelled: '已取消',
};
const DEFAULT_LIMIT = 20;

/**
 * 把 --project 的取值解析成项目 ID：prj_ 开头直接用，否则按名称精确/模糊匹配。
 * 记不住项目 ID 是命令行提需求的最大门槛，这里尽量省事；匹配到多个时明确报错，不猜。
 */
async function resolveProjectId(ref, options) {
  const value = String(ref ?? '').trim();
  if (!value) throw new Error('缺少 --project <项目ID 或名称>');
  if (value.startsWith('prj_')) return value;

  const projects = await api.listProjects({}, options);
  const exact = projects.find((project) => project.name === value);
  if (exact) return exact.project_id;

  const lower = value.toLowerCase();
  const hits = projects.filter((project) => (project.name || '').toLowerCase().includes(lower));
  if (hits.length === 1) return hits[0].project_id;
  if (hits.length === 0) throw new Error(`找不到项目：${value}`);
  throw new Error(
    `项目名「${value}」匹配到多个：${hits.map((p) => `${p.name}（${p.project_id}）`).join('、')}，请改用 --project <项目ID>`,
  );
}

function trimText(value) {
  return String(value ?? '').trim();
}

export async function run(argv, io = {}) {
  const out = io.stdout || ((line) => console.log(line));
  const err = io.stderr || ((line) => console.error(line));
  const options = { url: io.url, env: io.env, fetchImpl: io.fetchImpl };
  const [sub, ...rest] = argv;
  const { flags } = parseArgs(rest);

  try {
    if (sub === 'create') {
      let projectId;
      let text;
      try {
        projectId = await resolveProjectId(requireFlag(flags, 'project', '<项目ID 或名称>'), options);
        text = trimText(requireFlag(flags, 'text', '<原文>'));
      } catch (error) {
        printError(error, err);
        err(`用法：${meta.usage}`);
        return 1;
      }

      const kind = optionalFlag(flags, 'kind');
      if (kind !== undefined && !KINDS.includes(kind)) {
        err(`--kind 只能是 ${KINDS.join(' / ')}，当前为：${kind}`);
        return 1;
      }
      const level = optionalFlag(flags, 'level');
      if (level !== undefined && !LEVELS.includes(level)) {
        err(`--level 只能是 ${LEVELS.join(' / ')}，当前为：${level}`);
        return 1;
      }

      const requirement = await api.createRequirement({
        project_id: projectId,
        raw_text: text,
        kind,
        claimed_level: level,
        claimed_reason: optionalFlag(flags, 'reason'),
        source_ref: optionalFlag(flags, 'source'),
        author: optionalFlag(flags, 'author'),
      }, options);

      out(`需求已提交：${requirement.requirement_id}`);
      out(`项目：${requirement.project_id}　状态：${STATUS_TEXT[requirement.status] || requirement.status}　类型：${KIND_TEXT[requirement.kind] || requirement.kind}`);
      if (requirement.claimed_level) out(`自报等级：${requirement.claimed_level}`);
      return 0;
    }

    if (sub === 'list') {
      const projectId = await resolveProjectId(
        requireFlag(flags, 'project', '<项目ID 或名称>'),
        options,
      );
      const requirements = await api.listRequirements(
        {
          project_id: projectId,
          status: optionalFlag(flags, 'status'),
          kind: optionalFlag(flags, 'kind'),
          q: optionalFlag(flags, 'q'),
          author: optionalFlag(flags, 'author'),
        },
        options,
      );

      const all = Array.isArray(requirements) ? requirements : [];
      const limitRaw = optionalFlag(flags, 'limit');
      const limit = limitRaw === undefined ? DEFAULT_LIMIT : Number(limitRaw);
      if (!Number.isInteger(limit) || limit <= 0) {
        err(`--limit 必须是正整数，当前为：${limitRaw}`);
        return 1;
      }
      // 服务端按创建时间升序返回，终端里默认看最新的。
      const items = [...all].reverse().slice(0, limit);

      if (items.length === 0) {
        out('该项目还没有需求');
        return 0;
      }
      out(`需求（${all.length} 条，显示最新 ${items.length} 条）：`);
      for (const item of items) {
        const title = String(item.raw_text || '').split('\n')[0];
        out(
          `${item.requirement_id}  ${STATUS_TEXT[item.status] || item.status}  `
          + `${KIND_TEXT[item.kind] || item.kind}  ${title}`,
        );
      }
      if (all.length > items.length) out(`……另有 ${all.length - items.length} 条更早的需求，可用 --limit 调大`);
      return 0;
    }

    err(`用法：${meta.usage}`);
    return 1;
  } catch (error) {
    printError(error, err);
    return 1;
  }
}
