// sap question：待决问题。探索任务可以关联它，而不必虚构一个主干条目。

import { api } from '../api.mjs';
import { parseArgs, requireFlag, optionalFlag, collectFlagValues } from '../args.mjs';
import { printError } from '../format.mjs';

export const meta = {
  name: 'question',
  usage:
    'sap question add --project <id> --text <问题> [--by <名字>] [--raised-in meeting] [--with <参与人>]'
    + ' ｜ list --project <id> [--status open] ｜ show <id> ｜ comment <id> --by <名字> --text <意见>'
    + ' ｜ answer <id> --answer <结论> --by <名字> ｜ drop <id> --reason <理由>',
};

function printQuestion(out, question) {
  const scene = question.raised_in ? `（${question.raised_in}）` : '';
  out(`${question.question_id}  [${question.status}]${scene}  ${question.text}`);
  if (question.asked_by) out(`  提出：${question.asked_by}`);
  if ((question.participants || []).length) out(`  参与：${question.participants.join('、')}`);
  if (question.answer) out(`  结论：${question.answer}${question.answered_by ? `（${question.answered_by}）` : ''}`);
  if (question.drop_reason) out(`  作废：${question.drop_reason}`);
}

export async function run(argv, io = {}) {
  const out = io.stdout || ((line) => console.log(line));
  const err = io.stderr || ((line) => console.error(line));
  const { positionals, flags } = parseArgs(argv);
  const action = positionals[0];
  const options = { url: io.url, env: io.env, fetchImpl: io.fetchImpl };

  try {
    if (action === 'add') {
      const participants = collectFlagValues(argv, 'with');
      const question = await api.createQuestion({
        project_id: requireFlag(flags, 'project', '<project_id>'),
        text: requireFlag(flags, 'text', '<问题>'),
        asked_by: optionalFlag(flags, 'by'),
        raised_in: optionalFlag(flags, 'raised-in'),
        participants: participants.length ? participants : undefined,
      }, options);
      out(`待决问题已登记：${question.question_id}`);
      printQuestion(out, question);
      return 0;
    }

    if (action === 'show') {
      const questionId = positionals[1];
      if (!questionId) {
        err('缺少问题 ID：sap question show <question_id>');
        return 1;
      }
      const detail = await api.getQuestion(questionId, options);
      printQuestion(out, detail);
      const comments = detail.comments || [];
      if (comments.length) {
        out(`  讨论（${comments.length}）：`);
        for (const comment of comments) out(`    ${comment.author}：${comment.text}`);
      }
      return 0;
    }

    if (action === 'comment') {
      const questionId = positionals[1];
      if (!questionId) {
        err('缺少问题 ID：sap question comment <question_id> --by <名字> --text <意见>');
        return 1;
      }
      const comment = await api.addQuestionComment(questionId, {
        author: requireFlag(flags, 'by', '<名字>'),
        text: requireFlag(flags, 'text', '<意见>'),
      }, options);
      out(`已追加意见：${comment.comment_id}`);
      return 0;
    }

    if (action === 'list') {
      const rows = await api.listQuestions({
        project_id: optionalFlag(flags, 'project'),
        status: optionalFlag(flags, 'status'),
      }, options);
      if (rows.length === 0) {
        out('没有待决问题');
        return 0;
      }
      for (const question of rows) printQuestion(out, question);
      return 0;
    }

    if (action === 'answer') {
      const questionId = positionals[1];
      if (!questionId) {
        err('缺少问题 ID：sap question answer <question_id> --answer <结论>');
        return 1;
      }
      const question = await api.answerQuestion(questionId, {
        answer: requireFlag(flags, 'answer', '<结论>'),
        answered_by: optionalFlag(flags, 'by'),
      }, options);
      out(`已解决：${question.question_id}`);
      printQuestion(out, question);
      return 0;
    }

    if (action === 'drop') {
      const questionId = positionals[1];
      if (!questionId) {
        err('缺少问题 ID：sap question drop <question_id> --reason <理由>');
        return 1;
      }
      const question = await api.dropQuestion(questionId, {
        reason: requireFlag(flags, 'reason', '<理由>'),
        by: optionalFlag(flags, 'by'),
      }, options);
      out(`已作废：${question.question_id}`);
      printQuestion(out, question);
      return 0;
    }

    err(`用法：${meta.usage}`);
    return 1;
  } catch (error) {
    printError(error, err);
    return 1;
  }
}
