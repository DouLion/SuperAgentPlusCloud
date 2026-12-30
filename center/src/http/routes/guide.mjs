// 接入指引：无需授权就能访问。
//
// 用途：
//   1. 别的机器的 AI 客户端连上来时，知道怎么配（命令、参数、凭据位置）
//   2. 新人知道这是什么系统、怎么用
//
// 安全：这个路由不校验 token，所以**不能返回任何敏感信息**
// （token 本身、数据库连接串、内部路径的明文）。只给「怎么接」和「有什么」。

const GUIDE_VERSION = '2026-12-30';

/** 给 AI 客户端的接入信息（一个 URL 就够，不用装 node、不用源码）。 */
function clientGuide(baseUrl) {
  return {
    title: '给 AI 客户端（MCP 接入）',
    summary: '这是一个 MCP over HTTP 端点。只要一个 URL，不用装 node、不用源码、不用在本地跑进程。',
    server: {
      type: 'http',
      url: `${baseUrl}/sap-cloud/api/mcp`,
      headers: {
        Authorization: 'Bearer <token>',
      },
      note: '把 url 和 headers 原样填进客户端的 MCP 配置。不支持 HTTP 传输的老客户端才需要 stdio 方式（要 node 和源码，不推荐）。',
    },
    env: {
      note: 'HTTP 方式下凭据走 Authorization 头，不需要环境变量。',
    },
    clients: [
      {
        name: 'DeepSeek Harness',
        config: 'profile 的 cordis.patch.yml 里加 mcp-client：transport=http、url=http://192.168.0.7:8787/sap-cloud/api/mcp、headers.Authorization=Bearer <token>',
      },
      {
        name: 'Hermes Agent',
        config: '「02 配置」→「MCP /mcp」→「添加服务」→ 传输方式选「HTTP / SSE（远程服务）」→ 名称 sap_center、URL 填 http://192.168.0.7:8787/sap-cloud/api/mcp → 认证方式填 Bearer + token',
      },
      {
        name: 'Trae CN',
        config: 'Ctrl+, → 左下角「MCP」→ 右上角「+ 添加」→「手动配置」，粘贴 JSON：{"mcpServers":{"sap_center":{"type":"http","url":"http://192.168.0.7:8787/sap-cloud/api/mcp","headers":{"Authorization":"Bearer <token>"}}}}',
      },
      {
        name: 'Alma',
        config: '左下角「…」→「设置」→「MCP 服务器」→「+ 添加服务器」→ 选 Remote → 名称 sap_center、URL 填 http://192.168.0.7:8787/sap-cloud/api/mcp',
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
function toolGuide() {
  return {
    title: '有哪些工具',
    groups: [
      { group: '身份与开工', tools: ['sap_me（我是谁）', 'sap_bootstrap（开工包）', 'sap_task_workflow（四步模板）', 'sap_health（健康检查）'] },
      { group: '需求与评估', tools: ['sap_create_requirement', 'sap_create_task', 'sap_quick_change（一条完成需求→评估→决定→任务）'] },
      { group: '任务执行', tools: ['sap_claim（认领）', 'sap_my_tasks（我的任务）', 'sap_submit（提交成果）', 'sap_review（评审）', 'sap_add_comment（评论）'] },
      { group: '协作（MPAC）', tools: ['sap_begin_task（开工公告）', 'sap_check_overlap（冲突检查）', 'sap_yield_task（释放）', 'sap_list_task_intents（当前活跃意图）'] },
      { group: '记忆写入', tools: ['sap_create_experience（L6 经验）', 'sap_create_decision（L3 决策）', 'sap_create_domain_knowledge（L4 领域知识）', 'sap_update_experience（改经验）'] },
      { group: '记忆检索', tools: ['sap_search（全局搜索）', 'sap_search_experiences', 'sap_search_decisions', 'sap_search_domain_knowledge', 'sap_project_context（项目上下文）', 'sap_task_context（任务上下文）'] },
      { group: '反馈与治理', tools: ['sap_create_feedback（反馈）', 'sap_review_context（评审前拉齐）', 'sap_memory_health（记忆健康）'] },
    ],
    note: '完整清单调 sap_capabilities 拿，返回每个工具的名字、描述、是否写操作。',
  };
}

export function guideHandler({ req } = {}) {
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
      tools: toolGuide(),
      security: {
        note: '这个页面无需授权，只给「怎么接」和「有什么」。token 本身、数据库连接串、内部路径不会出现在这里。',
        token_location: 'AI 客户端的凭据放在 ~/.sap/token（Windows: %USERPROFILE%\\.sap\\token），一行一个 token。',
      },
    },
  };
}
