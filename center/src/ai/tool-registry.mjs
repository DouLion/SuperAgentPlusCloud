// AI 工具注册表：MCP（mcp-center 只读工具）+ 本地 git 只读工具。
// 对外只暴露 tools 定义与 execute(name,args)；模型只能看到白名单内的工具。

import { codedError } from '../db/json.mjs';
import { getActor } from '../db/actors.mjs';
import { PORT, mcpSecret } from '../config.mjs';
import { McpHttpClient } from './mcp-client.mjs';
import { gitToolDefinitions, runGitTool, GIT_TOOL_NAMES } from './git-tools.mjs';
import { AGENT_DRAFT_TOOL_NAMES, agentToolDefinitions, runAgentTool } from './agent-tools.mjs';
import { describeDataEndpoints, executeDataQuery } from './data-query.mjs';

/** 项目数据查询工具：只有该项目登记了数据源时才暴露给模型。 */
export function dataToolDefinitions(endpoints) {
  if (!endpoints || endpoints.length === 0) return [];
  const lines = endpoints.map((one, index) => [
    `${index + 1}. ${one.name}（${one.method}）`,
    `   作用：${one.summary || one.result_hint || '（未填写说明）'}`,
    `   参数：${JSON.stringify(one.param_schema || {})}`,
    one.source_note ? `   口径：${one.source_note}` : '',
  ].filter(Boolean).join('\n'));
  return [
    {
      type: 'function',
      function: {
        name: 'data_endpoints',
        description: '列出当前项目可以查的业务数据（例如降雨场次、站点、成果）。要查业务数据时先调用它，看有哪些动作和参数。',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'data_query',
        description: [
          '按动作名查询当前项目的业务数据（真实数据，不是记忆）。',
          '参数必须符合 data_endpoints 返回的 param_schema；路径占位符用 {name} 表示。',
          `可用动作：\n${lines.join('\n')}`,
        ].join('\n'),
        parameters: {
          type: 'object',
          properties: {
            endpoint: { type: 'string', description: '动作名，必须是 data_endpoints 里列出的名字' },
            params: {
              type: 'object',
              description: '查询参数（键名照 param_schema）',
              additionalProperties: true,
            },
          },
          required: ['endpoint'],
          additionalProperties: false,
        },
      },
    },
  ];
}

/** mcp-center 的只读工具；写工具（创建需求/任务、提交、评审等）不暴露给模型。 */
export const MCP_READ_ONLY_TOOL_NAMES = new Set([
  'sap_today',
  'sap_search',
  'sap_project_context',
  'sap_memory_layers',
  'sap_memory_health',
  'sap_review_context',
  'sap_submission_patch',
  'sap_list_comments',
  'sap_task_context',
  'sap_health',
  'sap_list_feedback',
  'sap_db_sources',
  'sap_db_tables',
  'sap_db_schema',
  'sap_db_query',
  'server_exec',
  'fs_list',
  'fs_read',
  'fs_write',
  'fs_grep',
  'server_run_script',
]);

/**
 * 执行类工具：能在部署机跑任意命令、写任意文件。
 *
 * 它们发的请求不继承当前用户的 Authorization，Center 在 auth_mode=optional
 * 时按 legacy 放行，等于绕过全部项目权限。所以**只给系统管理员**：
 * 装软件、查环境、写脚本这类平台运维动作本来就由管理员做；
 * 普通成员要写业务数据，走 mcp-center 的 sap_* 工具，让 Bearer 跟着请求走。
 */
export const MCP_EXECUTION_TOOL_NAMES = new Set([
  'server_exec',
  'server_run_script',
  'fs_write',
]);

/** 需要强制带上项目作用域的工具（防止模型传别的项目）。 */
const MCP_PROJECT_SCOPED = new Set([
  'sap_today',
  'sap_search',
  'sap_project_context',
  'sap_memory_health',
  'sap_list_feedback',
]);

const MCP_SUBMISSION_TOOLS = new Set([
  'sap_review_context',
  'sap_submission_patch',
  'sap_list_comments',
]);

/**
 * 只读判定：优先用 MCP 工具自带的 annotations.readOnlyHint（协议标准字段），
 * 没有 annotations 的旧工具才回落到手写名单。
 *
 * 为什么不再用手写白名单当唯一门槛：白名单是先设的限制，新加的只读工具会被误挡
 * （sap_search_domain_knowledge 就这样被挡过）。改为「工具自述只读 → 放行」，
 * 写工具由 write:true → readOnlyHint:false 自动被拒。
 */
function isReadOnlyTool(tool) {
  const hint = tool?.annotations?.readOnlyHint;
  if (typeof hint === 'boolean') return hint;
  return MCP_READ_ONLY_TOOL_NAMES.has(tool?.name);
}

/** 能跑好几分钟的工具：MCP 客户端超时要放宽到 10.5 分钟（工具自身还会再限时）。 */
const LONG_RUNNING_TOOLS = new Set(['server_exec', 'server_run_script']);
const LONG_RUNNING_TIMEOUT_MS = 630000;

function clip(value, max) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function toOpenAiTool(tool) {
  return {
    type: 'function',
    function: {
      name: tool.name,
      description: clip(tool.description, 300),
      parameters: tool.inputSchema,
    },
  };
}

function ensureSubmissionInProject(db, projectId, submissionId) {
  const row = db.prepare(
    `SELECT t.project_id AS project_id FROM submissions s
     JOIN tasks t ON t.task_id = s.task_id WHERE s.submission_id = ?`,
  ).get(String(submissionId || ''));
  if (!row || row.project_id !== projectId) {
    throw codedError('AI_TOOL_TARGET_FORBIDDEN', '该提交不在当前项目，不能读取', 403);
  }
}

function ensureTaskInProject(db, projectId, taskId) {
  const row = db.prepare('SELECT project_id FROM tasks WHERE task_id = ?').get(String(taskId || ''));
  if (!row || row.project_id !== projectId) {
    throw codedError('AI_TOOL_TARGET_FORBIDDEN', '该任务不在当前项目，不能读取', 403);
  }
}

/** 强制项目作用域（MCP 侧的 project_id / actor_id），并检查目标 id 属于本项目。 */
function scopeMcpArguments(db, projectId, actorId, name, args) {
  const out = { ...(args && typeof args === 'object' && !Array.isArray(args) ? args : {}) };
  if (MCP_PROJECT_SCOPED.has(name)) out.project_id = projectId;
  if (name === 'sap_today' && actorId && actorId !== 'legacy') out.actor_id = actorId;
  if (MCP_SUBMISSION_TOOLS.has(name)) {
    if (!out.submission_id) {
      throw codedError('AI_TOOL_ARGUMENT_REQUIRED', `${name} 需要 submission_id`, 400);
    }
    ensureSubmissionInProject(db, projectId, out.submission_id);
  }
  if (name === 'sap_task_context') {
    if (!out.task_id) throw codedError('AI_TOOL_ARGUMENT_REQUIRED', 'sap_task_context 需要 task_id', 400);
    ensureTaskInProject(db, projectId, out.task_id);
  }
  return out;
}

/**
 * 建立一个对话轮次使用的工具运行时。
 * @param {object} options
 * @param {object} options.db
 * @param {string} options.projectId
 * @param {string} [options.token] 当前请求的 Bearer token（透传给 MCP，按当前用户权限读取）
 * @param {string} [options.actorId]
 * @param {string} [options.centerUrl]
 * @param {string} [options.model] 当前模型名（写进草稿留档）
 */
export async function createToolRuntime(options = {}) {
  const { db, projectId, token, actorId, model = '' } = options;
  // 执行类工具（server_exec 等）能在部署机跑任意命令，其请求不带用户令牌，
  // 等于绕过项目权限；只对系统管理员开放。
  const isAdmin = Boolean(actorId && actorId !== 'legacy' && getActor(db, actorId)?.is_admin);
  const centerUrl = options.centerUrl
    || process.env.SAP_MCP_CENTER_URL
    || `http://127.0.0.1:${PORT}`;
  const notes = [];
  const definitions = [];
  let mcp = null;
  const allowed = new Set();
  const mcpSecretValue = mcpSecret();

  try {
    const env = {
      CENTER_URL: centerUrl,
      CENTER_TIMEOUT_MS: '30000',
      SAP_MCP_SECRET: mcpSecretValue,
    };
    if (token) env.SAP_AUTH_TOKEN = token;
    if (actorId && actorId !== 'legacy') env.SAP_ACTOR_ID = actorId;
    // 走 HTTP 连常驻的 mcp-center（8788），不 spawn 它——依赖方向只有 mcp-center → Center
    mcp = new McpHttpClient({ env });
    await mcp.connect();
    const listed = await mcp.listTools();
    for (const tool of listed) {
      if (!isReadOnlyTool(tool)) continue;
      // 执行类工具只给系统管理员，避免普通成员借 shell 绕过项目权限
      if (!isAdmin && MCP_EXECUTION_TOOL_NAMES.has(tool.name)) continue;
      if (!tool.inputSchema) continue;
      allowed.add(tool.name);
      definitions.push(toOpenAiTool(tool));
    }
  } catch (error) {
    notes.push(`MCP 工具服务暂不可用：${clip(error?.message || error, 200)}`);
    try {
      mcp?.close();
    } catch {
      // 忽略清理失败
    }
    mcp = null;
  }

  definitions.push(...gitToolDefinitions());
  // 「干活」工具：只产出草稿，采纳由人确认
  definitions.push(...agentToolDefinitions());
  // 项目业务数据查询（有登记数据源才给）
  const dataEndpoints = describeDataEndpoints(db, projectId);
  definitions.push(...dataToolDefinitions(dataEndpoints));

  return {
    definitions,
    notes,
    async execute(name, args = {}) {
      try {
        if (GIT_TOOL_NAMES.has(name)) {
          const data = await runGitTool(db, projectId, name, args);
          return { ok: true, data };
        }
        if (AGENT_DRAFT_TOOL_NAMES.has(name)) {
          const data = await runAgentTool(db, projectId, name, args, model);
          return { ok: true, data };
        }
        if (name === 'data_endpoints') {
          return { ok: true, data: { endpoints: describeDataEndpoints(db, projectId) } };
        }
        if (name === 'data_query') {
          const data = await executeDataQuery(db, projectId, args.endpoint, args.params || {});
          return data.ok ? { ok: true, data } : { ok: false, error: data.error, code: data.code };
        }
        if (!mcp || !allowed.has(name)) {
          return { ok: false, error: `工具不可用：${name}` };
        }
        const scoped = scopeMcpArguments(db, projectId, actorId, name, args);
        const data = await mcp.callTool(name, scoped,
          LONG_RUNNING_TOOLS.has(name) ? { timeoutMs: LONG_RUNNING_TIMEOUT_MS } : undefined);
        return { ok: true, data };
      } catch (error) {
        return {
          ok: false,
          error: clip(error?.message || error, 500),
          code: error?.code || 'AI_TOOL_FAILED',
        };
      }
    },
    close() {
      try {
        mcp?.close();
      } catch {
        // 忽略清理失败
      }
      mcp = null;
    },
  };
}

/**
 * 平台侧的助手：没选项目也能用「执行类」工具（跑命令 / 写脚本 / 读写文件）。
 * 这些工具不依赖项目，平台侧必须能用——用户明确说过「不一定 要选中项目才让用」。
 */
export async function createPlatformToolRuntime(options = {}) {
  const centerUrl = options.centerUrl
    || process.env.SAP_MCP_CENTER_URL
    || `http://127.0.0.1:${PORT}`;
  const notes = [];
  const definitions = [];
  let mcp = null;
  const allowed = new Set();

  try {
    const env = {
      CENTER_URL: centerUrl,
      CENTER_TIMEOUT_MS: '30000',
      SAP_MCP_SECRET: mcpSecret(),
    };
    if (options.token) env.SAP_AUTH_TOKEN = options.token;
    if (options.actorId && options.actorId !== 'legacy') env.SAP_ACTOR_ID = options.actorId;
    mcp = new McpHttpClient({ env });
    await mcp.connect();
    const listed = await mcp.listTools();
    for (const tool of listed) {
      // 平台侧：所有只读工具都可用（工具自述 readOnlyHint）。
      // 不再用手写白名单——那会把跨项目可读的行业知识（sap_search_domain_knowledge）也挡在外面。
      if (!isReadOnlyTool(tool)) continue;
      if (!tool.inputSchema) continue;
      allowed.add(tool.name);
      definitions.push(toOpenAiTool(tool));
    }
  } catch (error) {
    notes.push(`MCP 工具服务暂不可用：${clip(error?.message || error, 200)}`);
    try {
      mcp?.close();
    } catch {
      // 忽略清理失败
    }
    mcp = null;
  }

  return {
    definitions,
    notes,
    async execute(name, args = {}) {
      try {
        if (!mcp || !allowed.has(name)) {
          return { ok: false, error: `工具不可用：${name}` };
        }
        const data = await mcp.callTool(name, args,
          LONG_RUNNING_TOOLS.has(name) ? { timeoutMs: LONG_RUNNING_TIMEOUT_MS } : undefined);
        return { ok: true, data };
      } catch (error) {
        return {
          ok: false,
          error: clip(error?.message || error, 500),
          code: error?.code || 'AI_TOOL_FAILED',
        };
      }
    },
    close() {
      try {
        mcp?.close();
      } catch {
        // 忽略清理失败
      }
      mcp = null;
    },
  };
}
