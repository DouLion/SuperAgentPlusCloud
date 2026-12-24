// AI 助手的「干活」工具：生成/更新操作手册、把会议记录拆成需求草稿。
//
// 关键边界：这些工具**只产出草稿**（写 ai_suggestions，kind=agent_draft），
// 不直接创建制品、不直接建需求。采纳必须由人点确认（POST /ai/agent/drafts/:id/adopt）。

import { codedError, nowIso } from '../db/json.mjs';
import { createAiSuggestion, listAiSuggestions } from '../db/ai.mjs';
import { createArtifact, getArtifact, listArtifacts } from '../db/artifacts.mjs';
import { createRequirement } from '../db/requirements.mjs';

export const MANUAL_NAME_HINTS = ['操作手册', '使用手册', '用户手册', 'manual', '手册'];

function clip(value, max) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** 判断制品名像不像操作手册。 */
export function looksLikeManual(name) {
  const text = String(name || '').toLowerCase();
  return MANUAL_NAME_HINTS.some((hint) => text.includes(String(hint).toLowerCase()));
}

/** 列出项目里像操作手册的文档制品（最新在前，含正文供模型对比差异）。 */
export function findManuals(db, projectId) {
  const rows = listArtifacts(db, { project_id: projectId, type: 'document', limit: 100 });
  const items = (Array.isArray(rows) ? rows : rows.items || [])
    .filter((row) => looksLikeManual(row.name))
    .map((row) => ({
      artifact_id: row.artifact_id,
      name: row.name,
      version: row.version,
      status: row.status,
      created_at: row.created_at,
      published_at: row.published_at || null,
      chars: String(row.content?.markdown ?? row.content?.text ?? '').length,
      sections: (row.content?.sections || []).map((section) => ({
        title: section.title,
        chars: String(section.body || '').length,
      })),
      markdown_head: clip(String(row.content?.markdown ?? '').slice(0, 1200), 1200),
    }));
  return items.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

function validateSections(sections) {
  if (!Array.isArray(sections) || sections.length === 0) {
    throw codedError('MANUAL_SECTIONS_REQUIRED', '操作手册至少要有 1 个章节', 400);
  }
  return sections.map((section, index) => {
    const title = String(section?.title ?? '').trim();
    const body = String(section?.body ?? '').trim();
    if (!title || !body) {
      throw codedError('MANUAL_SECTION_INVALID', `第 ${index + 1} 个章节缺少标题或内容`, 400);
    }
    return { title: clip(title, 120), body: clip(body, 20000) };
  });
}

const TOOLS = [
  {
    name: 'manual_find',
    description: '查这个项目有没有已经生成过的操作手册（文档制品），返回版本、状态、章节概览和开头内容，用于判断要不要新建还是只改几处。',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
    handler: async ({ db, projectId }) => {
      const manuals = findManuals(db, projectId);
      return {
        project_id: projectId,
        count: manuals.length,
        manuals,
        hint: manuals.length === 0
          ? '还没有操作手册：如果用户要，可以用 manual_draft 生成一份完整草稿。'
          : '已有手册：先对比现有内容，只更新受功能改动影响的部分，用 manual_draft 提交新版本（填 supersedes_artifact_id）。',
      };
    },
  },
  {
    name: 'manual_draft',
    description: '生成或更新操作手册草稿（Markdown 章节）。只写草稿，不发布；人确认后才会成为正式制品。功能没变就原样给出，变了只改相关章节。',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '手册名称，例如「XX 平台操作手册」' },
        summary: { type: 'string', description: '本次手册的一句话说明' },
        sections: {
          type: 'array',
          description: '章节列表',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string', description: '章节标题' },
              body: { type: 'string', description: '章节正文（Markdown）' },
            },
            required: ['title', 'body'],
          },
        },
        supersedes_artifact_id: { type: 'string', description: '更新已有手册时填它的 artifact_id' },
        changed_sections: { type: 'array', items: { type: 'string' }, description: '本次改动涉及的章节标题' },
        reason: { type: 'string', description: '为什么这样改（功能没变 / 哪些功能变了）' },
      },
      required: ['name', 'summary', 'sections'],
      additionalProperties: false,
    },
    handler: async ({ db, projectId, args, model }) => {
      const name = String(args.name || '').trim();
      if (!name) throw codedError('MANUAL_NAME_REQUIRED', '手册需要名称', 400);
      const sections = validateSections(args.sections);
      const supersedes = args.supersedes_artifact_id ? String(args.supersedes_artifact_id) : null;
      let previous = null;
      if (supersedes) {
        const existing = getArtifact(db, supersedes);
        if (!existing || existing.project_id !== projectId) {
          throw codedError('MANUAL_SUPERSEDES_INVALID', '要更新的手册不存在，或不属于当前项目', 404);
        }
        previous = existing;
      }

      // 更新时自动合并：以旧版章节为底，同名章节用新内容替换，新增章节追加。
      // 这样「只改受影响的地方」不会把没提到的章节弄丢，也不用模型重写整本手册。
      const merged = [];
      const index = new Map();
      for (const section of previous?.content?.sections || []) {
        const title = String(section?.title ?? '').trim();
        if (!title || index.has(title)) continue;
        index.set(title, merged.length);
        merged.push({ title, body: String(section.body ?? '').trim() });
      }
      const applied = [];
      for (const section of sections) {
        if (index.has(section.title)) {
          merged[index.get(section.title)] = section;
          applied.push(section.title);
        } else {
          index.set(section.title, merged.length);
          merged.push(section);
          applied.push(section.title);
        }
      }
      const finalSections = previous ? merged : sections;
      const changed = previous
        ? [...new Set([...(args.changed_sections || []).map((one) => String(one).trim()).filter(Boolean), ...applied])]
        : [];

      const markdown = [
        `# ${name}`,
        '',
        `> ${clip(String(args.summary || ''), 300)}`,
        '',
        ...finalSections.flatMap((section) => [`## ${section.title}`, '', section.body, '']),
      ].join('\n');

      const suggestion = createAiSuggestion(db, {
        project_id: projectId,
        kind: 'agent_draft',
        payload: {
          action: 'manual',
          data: {
            name,
            summary: clip(String(args.summary || ''), 300),
            sections: finalSections,
            markdown,
            supersedes_artifact_id: supersedes,
            changed_sections: changed.map((one) => clip(one, 120)),
            reason: clip(String(args.reason || ''), 500),
          },
          model,
          created_at: nowIso(),
        },
        raw_response: JSON.stringify({
          name,
          summary: args.summary,
          sections: finalSections.map((one) => one.title),
          changed_sections: changed,
        }),
        model,
      });
      return {
        draft_id: suggestion.suggestion_id,
        action: 'manual',
        summary: previous
          ? `操作手册草稿「${name}」：在 v${previous.version} 基础上更新，共 ${finalSections.length} 章（改动 ${changed.length} 处），待人工确认`
          : `操作手册草稿「${name}」：${finalSections.length} 个章节，待人工确认后生成文档制品`,
        needs_confirmation: true,
      };
    },
  },
  {
    name: 'meeting_draft_requirements',
    description: '把会议记录 / 业主意见整理成需求草稿（每条含原文、类型、建议等级、理由、来源）。只写草稿，不直接建需求；人确认后批量录入。',
    input_schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: '需求草稿列表',
          items: {
            type: 'object',
            properties: {
              raw_text: { type: 'string', description: '需求原文（尽量保留提出人的原话）' },
              kind: { type: 'string', description: 'issue / improvement / change，默认 issue' },
              claimed_level: { type: 'string', description: '建议等级 L0–L4，可空' },
              claimed_reason: { type: 'string', description: '为什么这样定级 / 为什么提这条' },
              source_ref: { type: 'string', description: '来源，例如「2026-12 业主会议纪要 第 3 条」' },
            },
            required: ['raw_text'],
          },
        },
        source_ref: { type: 'string', description: '整批的来源说明（可填会议名称 / 日期）' },
        reason: { type: 'string', description: '整理口径说明' },
      },
      required: ['items'],
      additionalProperties: false,
    },
    handler: async ({ db, projectId, args, model }) => {
      const rawItems = Array.isArray(args.items) ? args.items : [];
      if (rawItems.length === 0) throw codedError('REQUIREMENT_DRAFTS_EMPTY', '至少给 1 条需求草稿', 400);
      if (rawItems.length > 30) throw codedError('REQUIREMENT_DRAFTS_TOO_MANY', '一次最多 30 条需求草稿', 400);
      const items = rawItems.map((item, index) => {
        const rawText = String(item?.raw_text ?? '').trim();
        if (!rawText) throw codedError('REQUIREMENT_DRAFT_INVALID', `第 ${index + 1} 条缺少原文`, 400);
        const kind = ['issue', 'improvement', 'change'].includes(item?.kind) ? item.kind : 'issue';
        return {
          raw_text: clip(rawText, 2000),
          kind,
          claimed_level: item?.claimed_level ? clip(item.claimed_level, 8) : null,
          claimed_reason: clip(String(item?.claimed_reason ?? ''), 500),
          source_ref: clip(String(item?.source_ref ?? args.source_ref ?? ''), 300),
        };
      });

      const suggestion = createAiSuggestion(db, {
        project_id: projectId,
        kind: 'agent_draft',
        payload: {
          action: 'requirements',
          data: {
            items,
            source_ref: clip(String(args.source_ref || ''), 300),
            reason: clip(String(args.reason || ''), 500),
          },
          model,
          created_at: nowIso(),
        },
        raw_response: JSON.stringify({ count: items.length, items: items.map((one) => one.raw_text) }),
        model,
      });
      return {
        draft_id: suggestion.suggestion_id,
        action: 'requirements',
        summary: `需求草稿 ${items.length} 条，待人工确认后录入项目`,
        needs_confirmation: true,
      };
    },
  },
];

export const AGENT_DRAFT_TOOL_NAMES = new Set(TOOLS.map((tool) => tool.name));

export function agentToolDefinitions() {
  return TOOLS.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.input_schema,
    },
  }));
}

export async function runAgentTool(db, projectId, name, args = {}, model = '') {
  const tool = TOOLS.find((one) => one.name === name);
  if (!tool) throw codedError('AI_TOOL_UNKNOWN', `未知工具：${name}`, 404);
  return tool.handler({ db, projectId, args: args && typeof args === 'object' ? args : {}, model });
}

/** 待确认草稿列表（按时间倒序，最多 50 条）。 */
export function listAgentDrafts(db, projectId) {
  const rows = listAiSuggestions(db, { project_id: projectId, kind: 'agent_draft' });
  const items = (Array.isArray(rows) ? rows : []).filter((row) => row.payload?.action);
  return items
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, 50)
    .map((row) => ({
      draft_id: row.suggestion_id,
      action: row.payload.action,
      created_at: row.created_at,
      summary: row.payload.action === 'manual'
        ? `操作手册「${row.payload.data?.name}」${row.payload.data?.sections?.length ?? 0} 章`
        : `需求草稿 ${row.payload.data?.items?.length ?? 0} 条`,
      payload: row.payload,
    }));
}

/** 采纳草稿：写制品 / 建需求。只有人能调用（路由层校验）。 */
export function adoptAgentDraft(db, projectId, draftId, actorId) {
  const row = db.prepare(
    'SELECT * FROM ai_suggestions WHERE suggestion_id = ? AND project_id = ? AND kind = ?',
  ).get(String(draftId || ''), projectId, 'agent_draft');
  if (!row) throw codedError('AGENT_DRAFT_NOT_FOUND', '草稿不存在，或不属于当前项目', 404);
  const payload = JSON.parse(row.payload);
  if (!payload || !payload.data) throw codedError('AGENT_DRAFT_INVALID', '草稿内容不完整', 409);

  if (payload.action === 'manual') {
    const data = payload.data;
    const sections = validateSections(data.sections);
    const artifact = createArtifact(db, {
      project_id: projectId,
      type: 'document',
      name: data.name,
      content: {
        kind: 'manual',
        markdown: data.markdown,
        sections,
        summary: data.summary,
        changed_sections: data.changed_sections || [],
        reason: data.reason || '',
        generated_by: 'ai',
        confirmed_by: actorId || 'human',
      },
      status: 'draft',
      created_by: actorId || 'human',
      supersedes: data.supersedes_artifact_id || undefined,
    });
    return { action: 'manual', artifact_id: artifact.artifact_id, version: artifact.version, status: artifact.status };
  }

  if (payload.action === 'requirements') {
    const created = [];
    for (const item of payload.data.items || []) {
      const requirement = createRequirement(db, {
        project_id: projectId,
        raw_text: item.raw_text,
        kind: item.kind,
        claimed_level: item.claimed_level || undefined,
        claimed_reason: item.claimed_reason || undefined,
        source_ref: item.source_ref || undefined,
        author: actorId || 'human',
      });
      created.push({ requirement_id: requirement.requirement_id, raw_text: requirement.raw_text });
    }
    return { action: 'requirements', created };
  }

  throw codedError('AGENT_DRAFT_ACTION_UNKNOWN', `未知草稿动作：${payload.action}`, 409);
}
