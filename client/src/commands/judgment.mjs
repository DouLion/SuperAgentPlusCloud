// sap judgment：方向性需求的判断点——登记、逐条裁决、AI 拆分草稿与采纳。
// 方向性需求不整条通过；决定前必须全部裁决完毕。

import { api } from '../api.mjs';
import { collectFlagValues, parseArgs, requireFlag } from '../args.mjs';
import { printError } from '../format.mjs';

export const meta = {
  name: 'judgment',
  usage: 'sap judgment draft --requirement <req_id> ｜ '
    + 'sap judgment add --requirement <req_id> --text <主张> [--text ...] [--by <名字>] ｜ '
    + 'sap judgment list --requirement <req_id> ｜ '
    + 'sap judgment judge <jdg_id> --verdict reasonable|unreasonable --reason <理由> --by <名字> ｜ '
    + 'sap judgment adopt --suggestion <sug_id> [--by <名字>] ｜ '
    + 'sap judgment drop <jdg_id>',
};

const VERDICT_TEXT = {
  reasonable: '合理',
  unreasonable: '不合理',
  undecided: '未决',
};

function printSummary(out, summary) {
  out(`共 ${summary.total} 条：合理 ${summary.reasonable} / 不合理 ${summary.unreasonable} / 未决 ${summary.undecided}`);
}

export async function run(argv, io = {}) {
  const out = io.stdout || console.log;
  const err = io.stderr || console.error;
  const [sub, ...rest] = argv;
  const { flags, positionals } = parseArgs(rest);
  const options = { url: io.url, env: io.env, fetchImpl: io.fetchImpl };

  try {
    if (sub === 'draft') {
      const requirementId = requireFlag(flags, 'requirement');
      const { suggestion, draft } = await api.judgmentDrafts(requirementId, options);
      out(`判断点草稿（建议，未生效）：${suggestion.suggestion_id}`);
      draft.items.forEach((item, index) => {
        out(`${index + 1}. ${item.text}`);
        out(`   倾向：${VERDICT_TEXT[item.verdict_tendency] || item.verdict_tendency}`);
        if (item.reason) out(`   理由：${item.reason}`);
        out(`   原文：${item.source_quote}`);
      });
      if ((draft.uncertainties || []).length) {
        out('不确定：');
        draft.uncertainties.forEach((one) => out(`  - ${one}`));
      }
      out(`采纳：sap judgment adopt --suggestion ${suggestion.suggestion_id}`);
      return 0;
    }

    if (sub === 'adopt') {
      const suggestionId = requireFlag(flags, 'suggestion');
      const result = await api.adoptJudgments(suggestionId, { created_by: flags.by }, options);
      out(`已采纳 ${result.items.length} 条判断点（全部待裁决）`);
      result.items.forEach((item) => out(`  ${item.judgment_id}  ${item.text}`));
      return 0;
    }

    if (sub === 'add') {
      const requirementId = requireFlag(flags, 'requirement');
      const texts = collectFlagValues(rest, 'text');
      if (!texts.length) {
        err('缺少 --text <主张>（可重复）');
        return 1;
      }
      const result = await api.addJudgments(requirementId, {
        items: texts.map((text) => ({ text: text.trim() })),
        created_by: flags.by,
      }, options);
      out(`已登记 ${result.items.length} 条判断点`);
      result.items.forEach((item) => out(`  ${item.judgment_id}  ${item.text}`));
      return 0;
    }

    if (sub === 'list') {
      const requirementId = requireFlag(flags, 'requirement');
      const result = await api.listJudgments(requirementId, options);
      printSummary(out, result.summary);
      for (const item of result.items) {
        out(`${item.judgment_id}  [${VERDICT_TEXT[item.verdict] || item.verdict}]  ${item.text}`);
        if (item.reason) out(`    理由：${item.reason}　裁决人：${item.judged_by ?? '—'}`);
      }
      return 0;
    }

    if (sub === 'judge') {
      const judgmentId = positionals[0] || flags.id;
      if (!judgmentId) {
        err('缺少判断点 ID');
        return 1;
      }
      const judgment = await api.judgePoint(judgmentId, {
        verdict: requireFlag(flags, 'verdict', 'reasonable|unreasonable'),
        reason: requireFlag(flags, 'reason'),
        judged_by: requireFlag(flags, 'by'),
      }, options);
      out(`已裁决：${judgment.text} → ${VERDICT_TEXT[judgment.verdict]}`);
      return 0;
    }

    if (sub === 'drop') {
      const judgmentId = positionals[0] || flags.id;
      if (!judgmentId) {
        err('缺少判断点 ID');
        return 1;
      }
      await api.deleteJudgment(judgmentId, options);
      out(`已删除判断点：${judgmentId}`);
      return 0;
    }

    err(`用法：${meta.usage}`);
    return 1;
  } catch (error) {
    printError(error, err);
    return 1;
  }
}
