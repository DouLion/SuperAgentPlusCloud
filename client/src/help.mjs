// 客户端帮助文本与命令清单。
// 已实现：submit / decide / show / tasks / claim / release（T2/T3）；
// deliver / review（T4）；change / impact（T5）；trunk（T6）；
// advise / plan / impacts（T8，需 Center 配置模型）；
// observe（P5 观测）、feedback（P5 反馈闭环）。

export const DEFAULT_CENTER_URL = 'http://127.0.0.1:8787';

/** 已实现并可执行的命令。 */
export const IMPLEMENTED_COMMANDS = [
  'submit',
  'quick',
  'decide',
  'show',
  'tasks',
  'claim',
  'release',
  'heartbeat',
  'deliver',
  'review',
  'trunk',
  'change',
  'impact',
  'advise',
  'plan',
  'impacts',
  'convention',
  'workflow',
  'artifact',
  'orchestrate',
  'actor',
  'delegate',
  'member',
  'command',
  'outbox',
  'agent',
  'caps',
  'candidates',
  'observe',
  'feedback',
  'material',
  'question',
  'judgment',
  'notify',
  'admin',
  'fact',
  'task',
  'subscribe',
  'requirement',
];

/** 已规划命令清单，顺序即帮助展示顺序。 */
export const PLANNED_COMMANDS = [
  {
    name: 'submit',
    usage: 'sap submit --project <id> --text <原文> [--kind bug|optimization|feature|direction|constraint] [--level L0..L4] [--reason ...] [--source ...] [--author <名字>]',
    desc: '提交需求或问题（保留原文与来源引用，可标类型）',
    implemented: true,
  },
  {
    name: 'requirement',
    usage:
      'sap requirement create --project <项目ID|名称> --text <原文> '
      + '[--kind issue|improvement|change] [--level L0..L4] [--reason ...] [--source ...] [--author <名字>] ｜ '
      + 'sap requirement list --project <项目ID|名称> [--status <状态>] [--kind <类型>] '
      + '[--q <关键词>] [--author <名字>] [--limit 20]',
    desc: '在终端提需求、查需求；--project 可以直接写项目名称，不必记项目 ID',
    implemented: true,
  },
  {
    name: 'quick',
    usage:
      'sap quick --project <id> --title <标题> --kind bug|optimization|feature --actor <actor_id> '
      + '--item <item_id> [--item ...] --done-when <完成条件> [--done-when ...] '
      + '[--description ...] [--scope ...] [--non-scope ...]',
    desc: '低影响快速改动：一条命令走完需求→评估→决定→任务（只允许 bug/optimization/feature，固定 L4）',
    implemented: true,
  },
  {
    name: 'decide',
    usage: 'sap decide --requirement <req_id> --conclusion <accepted|relevelled|needs_info|rejected|deferred> [--level L0..L4] [--reason ...] [--by <名字>]',
    desc: '对人员决定进行确认（接受/改级/追问/拒绝/暂缓）',
    implemented: true,
  },
  {
    name: 'show',
    usage: 'sap show --requirement <req_id> | sap show --task <task_id>',
    desc: '查看需求时间线，或任务、认领、提交与评审全链',
    implemented: true,
  },
  {
    name: 'tasks',
    usage: 'sap tasks --project <id> [--status open|claimed|...] [--requirement <id>]',
    desc: '查看任务列表与完成条件',
    implemented: true,
  },
  {
    name: 'claim',
    usage: 'sap claim --task <task_id> --worker <actor_id> [--role owner|collaborator] [--ttl 1800]',
    desc: '认领任务或作为协作者加入（带租约与 fencing）',
    implemented: true,
  },
  {
    name: 'release',
    usage: 'sap release [--claim <claim_id>] [--task <task_id>] --worker <actor_id> [--reason ...]',
    desc: '释放自己的认领，使任务回到可认领状态',
    implemented: true,
  },
  {
    name: 'heartbeat',
    usage: 'sap heartbeat --claim <claim_id> --worker <actor_id> [--ttl 1800]',
    desc: '续租自己持有的认领',
    implemented: true,
  },
  {
    name: 'deliver',
    usage: 'sap deliver --task <task_id> --worker <worker_id> --commit <repo@hash> [--claim <claim_id>] [--fencing <token>] [--summary ...] [--self-test ...] [--gap ...] [--resolve-question]',
    desc: '提交成果：commit 引用、自测与已知缺口；探索任务可用 --resolve-question 关闭待决问题',
    implemented: true,
  },
  {
    name: 'review',
    usage: 'sap review --submission <sub_id> --reviewer <reviewer_id> --conclusion <confirm|reject|needs_info> [--criterion "条件=结果" ...] [--reason ...]',
    desc: '按完成条件逐项评审（确认/打回/待补充）',
    implemented: true,
  },
  {
    name: 'trunk',
    usage:
      'sap trunk list --project <id> [--status proposed|active|superseded|retired] [--kind <类型>] ｜ '
      + 'show --item <item_id> ｜ '
      + 'propose --project <id> --kind <goal|scope|capability|business_rule|interface|data_contract|architecture_decision|other> '
      + '--statement <表述> [--rationale ...] [--source ...] [--by <名字>] ｜ '
      + 'confirm --item <item_id> --by <名字> [--valid-from <ISO>] ｜ '
      + 'retire --item <item_id> --by <名字>',
    desc: '主干条目：查看、提出（proposed 建议）、确认生效（active）与退役（retired）',
    implemented: true,
  },
  {
    name: 'change',
    usage: 'sap change propose --project <id> --reason <理由> --old <item_id> [...] [--requirement <req_id>] [--proposal "<kind>:<statement>"] [...] ｜ confirm/activate/close/show --change <chg_id>',
    desc: '主干变更：提出、确认、生效、关闭与查看（影响处置未完成不能关闭）',
    implemented: true,
  },
  {
    name: 'impact',
    usage: 'sap impact add --change <chg_id> --type <task|submission|document|test|other> --target <id> [--owner <名字>] ｜ update --impact <imp_id> --status <to_check|affected|not_affected> [--resolution ...] [--reason ...]',
    desc: '影响对象登记与逐项处置（区分待检查与确认无影响）',
    implemented: true,
  },
  {
    name: 'advise',
    usage: 'sap advise --requirement <req_id>',
    desc: '生成评估建议（等级、关联条目、影响摘要、不确定项、建议动作）；建议未生效',
    implemented: true,
  },
  {
    name: 'plan',
    usage: 'sap plan --requirement <req_id>',
    desc: '生成任务拆解草稿（purpose、done_when、服务条目）；草稿未生效',
    implemented: true,
  },
  {
    name: 'impacts',
    usage: 'sap impacts --change <chg_id>',
    desc: '生成主干变更的影响候选；仅候选，不登记影响项',
    implemented: true,
  },
  {
    name: 'convention',
    usage: 'sap convention list|show|create|activate|retire|import ...',
    desc: '约定包：团队模板、项目快照、激活、退役与导入',
    implemented: true,
  },
  {
    name: 'workflow',
    usage: 'sap workflow list|show|create|activate|retire|seed ...',
    desc: '编排模板：版本状态、DAG 校验与内置 contract-first-api',
    implemented: true,
  },
  {
    name: 'artifact',
    usage: 'sap artifact list|show|create|validate|publish|retire|doc ...',
    desc: '项目制品：API 契约、文档与 Mock 的版本、校验和发布',
    implemented: true,
  },
  {
    name: 'orchestrate',
    usage: 'sap orchestrate --requirement <req_id> [--workflow <wft_id>] ｜ adopt --suggestion <sug_id> --by <名字> --contract-name <名称>',
    desc: 'T14 API 契约优先编排：先生成未生效建议；具名采纳后创建 draft 契约与 open 任务',
    implemented: true,
  },
  {
    name: 'actor',
    usage: 'sap actor create|list|show|disable|token|revoke-token ...',
    desc: 'P1 主体与凭据：human / agent / service；agent 必须绑定人员责任人',
    implemented: true,
  },
  {
    name: 'delegate',
    usage: 'sap delegate add|list|revoke ...',
    desc: 'P1 委派：Agent 代表人员行动，可限项目与动作，可撤销',
    implemented: true,
  },
  {
    name: 'member',
    usage: 'sap member add|list --project <id> ...',
    desc: 'P1 项目成员与角色：owner/contributor/reviewer/direction/publisher/observer',
    implemented: true,
  },
  {
    name: 'command',
    usage: 'sap command result --id <command_id>',
    desc: 'P3 命令结果查询：请求超时后先查结果，不要盲目重试写操作',
    implemented: true,
  },
  {
    name: 'outbox',
    usage: 'sap outbox list [--status pending|delivered] [--limit 50] ｜ sap outbox dispatch [--limit 50]',
    desc: 'P3 事件投递箱：查看待投递事件并派发',
    implemented: true,
  },
  {
    name: 'agent',
    usage: 'sap agent inbox|claim|heartbeat|deliver|release ...（需 agent 凭据）',
    desc: 'P4 Agent 接入：拉取可认领任务、认领、续租、交付、释放',
    implemented: true,
  },
  {
    name: 'caps',
    usage: 'sap caps set --actor <id> --key <能力> [--level basic|standard|expert] ｜ sap caps list --actor <id>',
    desc: 'P4 主体能力：只用于候选人推荐，不产生授权',
    implemented: true,
  },
  {
    name: 'candidates',
    usage: 'sap candidates --task <task_id>',
    desc: 'P4 候选主体推荐：按编排节点的 role_hint 匹配能力',
    implemented: true,
  },
  {
    name: 'observe',
    usage: 'sap observe actors ｜ stuck [--project <id>] ｜ stats [--project <id>]',
    desc: 'P5 观测：主体在线状态、卡住任务、流水线指标',
    implemented: true,
  },
  {
    name: 'feedback',
    usage:
      'sap feedback --kind <bug|feature|improvement|question|praise> --title <标题> [--body <描述>] '
      + '[--expected ...] [--actual ...] [--steps ...] [--project-id <id>] [--page-url <页面>] '
      + '[--severity low|normal|high|critical] [--tag <标签>] [--actor-id <id>] ｜ '
      + 'sap feedback list [--project-id <id>|all] [--status new|triaged|accepted|rejected|duplicate|implemented|closed] '
      + '[--kind <类型>] [--severity <级别>] [--q <关键词>] [--limit 20] [--offset 0] ｜ '
      + 'sap feedback show <fb_id> ｜ '
      + 'sap feedback convert <fb_id> [--project-id <id>] [--kind <类型>] [--raw-text <文本>]',
    desc: 'P5 使用反馈：提交、列表、详情与转需求（反馈是业务记录，不写入公共记忆）',
    implemented: true,
  },
  {
    name: 'material',
    usage: 'sap material add|list|show|extract|accept|reject ...',
    desc: '材料导入与 AI 提取：只产生草稿，采纳后才生成需求或约定',
    implemented: true,
  },
  {
    name: 'question',
    usage: 'sap question add --project <id> --text <问题> [--raised-in meeting] [--with <参与人>] ｜ list ｜ show <id> ｜ comment <id> --by <名字> --text <意见> ｜ answer <id> --answer <结论> ｜ drop <id> --reason <理由>',
    desc: '待决问题：可多人讨论（会议痕迹只追加）',
    implemented: true,
  },
  {
    name: 'judgment',
    usage: 'sap judgment draft --requirement <req_id> ｜ add --requirement <req_id> --text <主张> ｜ '
      + 'list --requirement <req_id> ｜ judge <jdg_id> --verdict reasonable|unreasonable --reason <理由> --by <名字> ｜ '
      + 'adopt --suggestion <sug_id> ｜ drop <jdg_id>',
    desc: '方向性需求拆判断点：逐条裁决合理/不合理，未裁决完不能通过',
    implemented: true,
  },
  {
    name: 'notify',
    usage: 'sap notify list [--actor <id>] [--unread] ｜ read <id> ｜ read-all --actor <id> ｜ prefs --actor <id> [--set kind=on|off] ｜ scan',
    desc: 'E 枝站内通知：可认领、待评审、待判断、待检查影响与租约临期提醒',
    implemented: true,
  },
  {
    name: 'admin',
    usage: 'sap admin backup --target <file> ｜ verify --path <file> ｜ health',
    desc: 'E 枝运行可靠性：数据库备份、备份校验与健康检查',
    implemented: true,
  },
  {
    name: 'repo',
    usage: 'sap repo add --project <id> --name <名称> [--path <本地路径>] [--url <git 地址>] [--branch main] ｜ list --project <id> ｜ show <id> ｜ archive <id> ｜ sync <id> [--limit N] ｜ commits <id>',
    desc: '项目代码仓库：登记多个 git 来源，从本地只读同步真实提交',
    implemented: true,
  },
  {
    name: 'verify',
    usage: 'sap verify --submission <sub_id>',
    desc: '核对提交引用的 commit 是否真实存在于项目 git 事实中',
    implemented: true,
  },
  {
    name: 'fact',
    usage: 'sap fact add --project <id> --source git|ci|issue|chat|other --kind commit|build|test_run|issue|message --external-id <id> --file payload.json ｜ list ｜ show --fact <id>',
    desc: 'G 枝外部事实：只读证据，可引用到提交与任务，不改变任务状态',
    implemented: true,
  },
  {
    name: 'task',
    usage: 'sap task link-facts --task <id> --fact <fact_id> [--fact ...] ｜ facts --task <id>',
    desc: 'G 枝：把外部事实关联到任务，只记关联不改状态',
    implemented: true,
  },
  {
    name: 'subscribe',
    usage: 'sap subscribe add --url <http(s)> [--topic <t> ...] [--secret <密钥>] ｜ list ｜ remove --id <id>',
    desc: 'G 枝 outbox webhook 订阅：按 topic 投递，可 HMAC 签名',
    implemented: true,
  },
];

export function buildHelp(centerUrl = DEFAULT_CENTER_URL) {
  const lines = PLANNED_COMMANDS.map((cmd) => {
    const mark = cmd.implemented ? '' : '（未实现）';
    return `  ${cmd.name.padEnd(8)} ${cmd.desc}${mark}\n          用法：${cmd.usage}`;
  });
  return [
    'SuperAgentPlus Client (sap)',
    '',
    `Center 地址：${centerUrl}（环境变量 CENTER_URL 可覆盖）`,
    '',
    '鉴权：设置 SAP_AUTH_TOKEN 或追加 --token <token>（人员专属动作必须使用 human 凭据）。',
    '幂等：写操作自动带 command_id；超时后用 sap command result --id <id> 查结果。',
    '',
    '可用命令：',
    ...lines,
    '',
    '当前进度：P5 反馈闭环（sap feedback 提交 / 列表 / 详情 / 转需求）与 G 枝外部工具只读适配。',
  ].join('\n');
}
