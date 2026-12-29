// 行为习惯的「对话式起草」：一个干净的 AI，只做一件事——
// 把用户说的想法转成一条条思考约束。
//
// 为什么单独开一个：工作区的 AI 带着项目记忆、历史决定、既有习惯，
// 它写出来的东西会带项目偏见。这里要的是一份纯粹的约束，
// 所以这个 AI 不注入任何项目上下文，只带当前草稿。
import { codedError } from '../db/json.mjs';
import { llmConfig } from '../config.mjs';
import { chatWithRaw } from './provider.mjs';

const SYSTEM = [
  '你的任务：帮用户把「我希望 AI 怎么思考」这件事，写成一条条清晰的思考约束。',
  '',
  '你不是在扮演任何角色，也不是在给建议。用户说一件，你补一条。',
  '',
  '约束的写法要求：',
  '1. 每条是可执行的行为，不是形容词。',
  '   不写「要深思熟虑」，写「不清楚就说不清楚，不要为了完整而编」。',
  '   不写「要有探索精神」，写「先试，把碰壁记下来，不要一次给完整方案」。',
  '2. 每条不超过 30 字，说人话。',
  '3. 一次给 3-6 条，不要凑数，也不要漏掉用户明确说过的。',
  '4. 如果用户说的和已有的重复，合并，不要并列两条一样的。',
  '5. 如果用户说的互相矛盾（比如既要快又要全），指出来，让用户定。',
  '',
  '输出：只输出 JSON 对象，不要 Markdown，不要解释。',
  '格式：{"constraints":[{"text":"约束内容","note":"为什么（可空）"}]}',
].join('\n');

/**
 * 根据对话历史 + 当前草稿，产出新一轮约束。
 * @param {object} input { history: [{role, content}], current: [{text, note}] }
 * @returns {Promise<{ constraints: Array<{text:string, note:string}> }>}
 */
export async function draftBehaviorConstraints(input = {}) {
  const history = Array.isArray(input.history) ? input.history.slice(-12) : [];
  const current = Array.isArray(input.current) ? input.current : [];
  const last = history.at(-1);
  if (!last || last.role !== 'user' || !String(last.content ?? '').trim()) {
    throw codedError('BEHAVIOR_DRAFT_MESSAGE_REQUIRED', '最后一条消息必须是用户的要求', 400);
  }

  const currentBlock = current.length > 0
    ? `【当前已有的约束】\n${current.map((one, i) => `${i + 1}. ${one.text}${one.note ? `（${one.note}）` : ''}`).join('\n')}\n\n`
    : '【当前已有的约束】（还没有）\n\n';

  // chatWithRaw 只收 { system, user }，所以把历史压成一段上下文
  const historyBlock = history.length > 0
    ? `【之前的对话】\n${history.map((one) => `${one.role === 'user' ? '用户' : '助手'}：${String(one.content ?? '').trim()}`).join('\n')}\n\n`
    : '';

  const userText = [
    historyBlock,
    currentBlock,
    `用户刚才说的是：「${String(last.content).trim()}」`,
    '按上面的要求更新约束。只输出 JSON。',
  ].join('\n');

  const { data, raw } = await chatWithRaw({ system: SYSTEM, user: userText });
  let parsed = null;
  try {
    parsed = typeof data === 'string' ? JSON.parse(data) : data;
  } catch {
    parsed = null;
  }
  const list = Array.isArray(parsed?.constraints)
    ? parsed.constraints
    : (Array.isArray(parsed) ? parsed : null);
  if (!list) {
    throw codedError(
      'BEHAVIOR_DRAFT_BAD_RESPONSE',
      `模型没按要求返回约束数组，原始返回：${String(raw ?? '').slice(0, 200)}`,
      502,
    );
  }
  return {
    constraints: list
      .map((one) => {
        if (typeof one === 'string') return { text: one.trim(), note: '' };
        return {
          text: String(one?.text ?? '').trim(),
          note: String(one?.note ?? '').trim(),
        };
      })
      .filter((one) => one.text !== ''),
    model: llmConfig().model,
  };
}
