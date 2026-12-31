// 接入指引：无需授权就能访问。
//
// 用途：
//   1. 别的机器的 AI 客户端连上来时，知道怎么配（命令、参数、凭据位置）
//   2. 新人知道这是什么系统、怎么用
//
// 安全：这个路由不校验 token，所以**不能返回任何敏感信息**
// （token 本身、数据库连接串、内部路径的明文）。只给「怎么接」和「有什么」。

const GUIDE_VERSION = '2026-12-31';

/** mcp-center 的 HTTP 端点：独立端口 8788，统一挂在 /sap-cloud/ 下。 */
function mcpEndpoint(baseUrl) {
  try {
    const url = new URL(baseUrl);
    return `http://${url.hostname}:8788/sap-cloud/mcp`;
  } catch {
    return 'http://<host>:8788/sap-cloud/mcp';
  }
}

/** mcp-center 的内网地址：工具清单走 HTTP 拉，不 import 它的代码（依赖方向单向）。 */
function mcpInternalBase() {
  return String(process.env.MCP_CENTER_URL || 'http://127.0.0.1:8788').replace(/\/+$/, '');
}

/** 给 AI 客户端的接入信息（一个 URL 就够，不用装 node、不用源码）。 */
function clientGuide(baseUrl) {
  const mcpUrl = mcpEndpoint(baseUrl);
  return {
    title: '给 AI 客户端（MCP 接入）',
    summary: '这是一个 MCP over HTTP 端点。只要一个 URL，不用装 node、不用源码、不用在本地跑进程。',
    server: {
      type: 'http',
      url: mcpUrl,
      headers: {
        Authorization: 'Bearer <token>',
      },
      note: 'mcp-center 自己的端口是 8788（不是 Center 的 8787）。把 url 和 headers 原样填进客户端的 MCP 配置。不支持 HTTP 传输的老客户端才需要 stdio 方式（要 node 和源码，不推荐）。',
    },
    token: {
      title: 'token 从哪来',
      steps: [
        '① 由项目负责人在 SAP 网页「成员」页给你签发授权码（sap_ 开头的字符串）',
        '② 用它登录网页：打开 https://<host>:8787/sap-cloud/login，输入授权码',
        '③ 登录后从浏览器里取 token：开发者工具 → Application → Local Storage → sap.token',
        '④ 用这个 token 填进客户端配置：Authorization: Bearer <刚才那串>',
      ],
      storage: 'AI 客户端不用自己存：HTTP 方式下 token 写进配置文件的 headers 里。本地脚本/CLI 才会读 ~/.sap/token（Windows: %USERPROFILE%\\.sap\\token）。',
      note: '网页登录拿到的 token 有效期 24 小时，过期后会自动续（同一浏览器内）。客户端里配的是长期授权码对应的 token，过期要重新取。',
    },
    env: {
      note: 'HTTP 方式下凭据走 Authorization 头，不需要环境变量。',
    },
    clients: [
      {
        name: 'DeepSeek Harness',
        config: `连接器 → 连接方式 URL → 名称 sap_center、URL 填 ${mcpUrl} → 认证 Bearer 令牌 → 填授权码`,
      },
      {
        name: 'Hermes Agent',
        config: `「02 配置」→「MCP /mcp」→「添加服务」→ 传输方式选「HTTP / SSE（远程服务）」→ 名称 sap_center、URL 填 ${mcpUrl} → 认证方式填 Bearer + token`,
      },
      {
        name: 'Trae CN',
        config: `Ctrl+, → 左下角「MCP」→ 右上角「+ 添加」→「手动配置」，粘贴 JSON：{"mcpServers":{"sap_center":{"type":"http","url":"${mcpUrl}","headers":{"Authorization":"Bearer <token>"}}}}`,
      },
      {
        name: 'Alma',
        config: `左下角「…」→「设置」→「MCP 服务器」→「+ 添加服务器」→ 选 Remote → 名称 sap_center、URL 填 ${mcpUrl}`,
      },
    ],
    first_step: '接完后先调 sap_me 验证身份。返回真人（actor_id + display_name）说明凭据通了；返回 401 AUTH_REQUIRED 说明 token 没带上或已失效。',
  };
}

/** 给人的概念说明。 */
function humanGuide() {
  return {
    title: '给人（这是什么、怎么用）',
    what: 'SuperAgentPlusCloud 是内网自用的项目工作台：把需求、任务、主干、决策、经验放在一个地方，让项目推进时「当前有效的决定、依据、影响范围」可追溯、可协作。',
    why: '需求会变、约定会作废、人会换、会话会丢。真正让人崩溃的不是变化本身，而是变化之后没人说得清「当初为什么这样定、现在还算不算数」。',
    core_flow: [
      '提出需求',
      '评估影响（做不做 / 怎么做 / 工作量多大）',
      '被授权者确认',
      '拆解任务',
      '认领执行',
      '提交 Git 与证据',
      '评审',
    ],
    ai_rule: 'AI 只出草稿，公共记忆只通过 MCP 维护。激活约定、发布契约、创建正式任务、评审通过，都必须由人或明确规则确认。',
    memory_layers: [
      { layer: 'L0', name: '指令入口', what: 'AGENTS.md、子目录约定' },
      { layer: 'L1', name: '会话工作记忆', what: '当前目标、不做范围、已改文件、待决问题' },
      { layer: 'L2', name: '项目协作记忆', what: '任务意图、文件范围、冲突、参与者' },
      { layer: 'L3', name: '项目决策记忆', what: '决定、理由、被否方案、证据' },
      { layer: 'L4', name: '领域知识', what: '行业背景、业务概念、业务规则、典型流程' },
      { layer: 'L5', name: '项目权威记录', what: '主干、约定、契约、任务、已确认决定' },
      { layer: 'L6', name: '项目经验', what: '踩坑记录、复盘结论、可复用模式' },
      { layer: 'L7', name: '跨项目共享记忆', what: '团队约定模板、可复用模式、跨项目教训' },
      { layer: 'L8', name: '证据层', what: '代码、测试、Git、文档、日志' },
    ],
    task_flow: [
      { step: 1, name: '分析目的确认意图', detail: '说清这个活儿对应 SAP 里哪条需求/哪个任务，逐条列「目的1 确认 / 目的2 确认…」' },
      { step: 2, name: '登记开工', detail: '调 sap_claim（任务）或 sap_begin_task（协作）' },
      { step: 3, name: '汇报完成', detail: '逐条说明；值得记的写进 L6 经验（sap_create_experience）' },
      { step: 4, name: '等验收', detail: '验收后更新状态，做后续（提交、评审、关闭）' },
    ],
  };
}

/** 工具清单（按用途分组，只给名字和一句话）。 */
/** 工具清单：走 HTTP 问 mcp-center 的 /tools，保证和实际能力一致（不 import 它的代码）。 */
async function toolGuide() {
  let tools = [];
  try {
    const response = await fetch(`${mcpInternalBase()}/sap-cloud/tools`, {
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(3000)
        : undefined,
    });
    if (response.ok) {
      const payload = await response.json();
      tools = Array.isArray(payload?.tools) ? payload.tools : [];
    }
  } catch {
    tools = [];
  }

  const items = tools.map((tool) => ({
    name: tool.name,
    write: tool.write === true,
    summary: tool.summary,
  }));

  // 按用途分组：看名字前缀归类
  const groupOf = (name) => {
    if (/^(sap_me|sap_bootstrap|sap_health|sap_task_workflow|sap_capabilities)$/.test(name)) return '身份与开工';
    if (/^(sap_create_requirement|sap_create_task|sap_quick_change|sap_create_feedback)$/.test(name)) return '需求与反馈';
    if (/^(sap_claim|sap_my_tasks|sap_submit|sap_review|sap_add_comment|sap_review_context|sap_list_comments|sap_submission_patch)$/.test(name)) return '任务执行';
    if (/^(sap_begin_task|sap_check_overlap|sap_yield_task|sap_list_task_intents)$/.test(name)) return '协作（MPAC）';
    if (/^(sap_create_experience|sap_create_decision|sap_create_domain_knowledge|sap_update_experience|sap_update_decision|sap_update_domain_knowledge|sap_verify_experience|sap_list_stale_experiences)$/.test(name)) return '记忆写入';
    if (/^(sap_search|sap_search_experiences|sap_search_decisions|sap_search_domain_knowledge|sap_project_context|sap_task_context|sap_today|sap_my_tasks|sap_memory_health|sap_memory_layers|sap_conventions|sap_domain_knowledge|sap_glossary|sap_models)$/.test(name)) return '记忆检索';
    if (/^(sap_db_|fs_|server_)/.test(name)) return '数据与执行';
    return '其他';
  };

  const order = [
    '身份与开工',
    '需求与反馈',
    '任务执行',
    '协作（MPAC）',
    '记忆写入',
    '记忆检索',
    '数据与执行',
    '其他',
  ];

  const buckets = new Map(order.map((one) => [one, []]));
  for (const item of items) {
    const key = groupOf(item.name);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }

  const groups = order
    .filter((one) => (buckets.get(one) || []).length > 0)
    .map((one) => ({ group: one, tools: buckets.get(one) }));

  return {
    title: '有哪些工具',
    total: items.length,
    write_count: items.filter((one) => one.write).length,
    groups,
    note: '这份清单是实时的（HTTP 问 mcp-center 的 /tools），新增工具后自动出现。调 sap_capabilities 也能拿完整字段。',
  };
}

export async function guideHandler({ req } = {}) {
  const host = req?.headers?.host || '192.168.0.7:8787';
  const baseUrl = `http://${host}`;
  return {
    status: 200,
    body: {
      version: GUIDE_VERSION,
      product: 'SuperAgentPlusCloud',
      tagline: '让项目像一棵树生长：生出枝桠，长成粗干，再生出更多枝叶。',
      client: clientGuide(baseUrl),
      human: humanGuide(),
      tools: await toolGuide(),
      security: {
        note: '这个页面无需授权，只给「怎么接」和「有什么」。token 本身、数据库连接串、内部路径不会出现在这里。',
        token_location: 'AI 客户端的凭据放在 ~/.sap/token（Windows: %USERPROFILE%\\.sap\\token），一行一个 token。',
      },
    },
  };
}
