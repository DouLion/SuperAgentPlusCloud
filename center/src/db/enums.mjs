// Center 状态与类型枚举（T7 归置）。
// 全部枚举集中于此，供数据访问层与 HTTP 层共用。

export const TRUNK_ITEM_KINDS = [
  'goal',
  'scope',
  'capability',
  'business_rule',
  'interface',
  'data_contract',
  'architecture_decision',
  'other',
];

export const TRUNK_ITEM_STATUSES = ['proposed', 'active', 'superseded', 'retired'];

/**
 * 领域知识的范围：这是「谁的」知识。
 * 读取权重从高到低：
 *   project（项目内）> platform（平台侧：国家规范、通用工具经验、平台约定）
 *   > team（至少 2 个项目验证过）> industry（行业/标准）。
 *
 * platform 与 team 的区别：team 的语义是「跨项目验证过的经验」，
 * 国家下发的规范不是「验证过的经验」，所以单独放 platform。
 */
export const TRUNK_ITEM_SCOPES = ['platform', 'team', 'industry', 'project'];
export const TRUNK_ITEM_SCOPE_WEIGHT = { project: 0, platform: 1, team: 2, industry: 3 };

/** 领域知识的粒度：一条记忆装多少东西。越细越省上下文。 */
export const TRUNK_ITEM_GRANULARITIES = ['topic', 'table', 'experience', 'rule'];

export const PROJECT_STATUSES = ['active', 'paused', 'archived'];

/**
 * 项目可见性：public 全平台可见；private 只有项目成员（含创建者）可见。
 * 默认 public —— 个人研究性项目先建起来，需要时再收紧。
 */
export const PROJECT_VISIBILITIES = ['public', 'private'];

/**
 * 项目归属：company 公司项目（团队共用）；personal 个人项目。
 * 个人项目在前端再按「是不是自己创建的」拆成「自己的项目」和「其他人的项目」。
 */
export const PROJECT_OWNER_KINDS = ['company', 'personal'];

export const REQUIREMENT_STATUSES = [
  'submitted',
  'needs_info',
  'assessed',
  'accepted',
  'rejected',
  'cancelled',
];

/**
 * 需求类型（P13 简化）：3 种，不再细分。
 * 旧枚举映射：bug/other → issue；optimization/feature → improvement；direction/constraint → change。
 */
export const REQUIREMENT_KINDS = ['issue', 'improvement', 'change'];

/** 旧需求类型 → 新类型；旧数据迁移与兼容读取用。 */
export const LEGACY_REQUIREMENT_KIND_MAP = Object.freeze({
  bug: 'issue',
  other: 'issue',
  optimization: 'improvement',
  feature: 'improvement',
  direction: 'change',
  constraint: 'change',
});

/** 需求类型中文标签。 */
export const REQUIREMENT_KIND_LABELS = Object.freeze({
  issue: '问题',
  improvement: '改进',
  change: '变更',
});

/** 评估置信度。 */
export const CONFIDENCE_LEVELS = ['high', 'medium', 'low'];

/** 判断点裁决：方向性需求逐条过，不整条 yes/no。 */
export const JUDGMENT_VERDICTS = ['reasonable', 'unreasonable', 'undecided'];

/**
 * 任务关注点：一条需求天然跨几条责任线，拆解要按关注点切，而不是按功能点切。
 */
export const TASK_CONCERNS = [
  'data_source',   // 数据来源：数据从哪来、谁提供、结构是什么
  'processing',    // 数据处理：转换、聚合、计算
  'presentation',  // 展示与接口：页面怎么放、接口怎么给
  'acceptance',    // 验收与测试
  'integration',   // 联调
  'other',         // 尚未归类
];

/** 判断一条需求是否天然跨模块时需要覆盖的关注点。 */
export const CORE_CONCERNS = ['data_source', 'processing', 'presentation'];

/** 问题被提出的场景：会议是常态，不是单人笔记。 */
export const QUESTION_SCENES = ['meeting', 'im', 'issue', 'other'];

/** 影响等级；undecided 表示评估未完成定级。 */
export const LEVELS = ['L0', 'L1', 'L2', 'L3', 'L4'];
export const ASSESSMENT_LEVELS = [...LEVELS, 'undecided'];

export const PROPOSED_ACTIONS = ['accept', 'relevel', 'ask', 'reject', 'investigate'];

export const ASSESSOR_TYPES = ['AI', 'human', 'rule'];

export const DECISION_CONCLUSIONS = [
  'accepted',
  'relevelled',
  'needs_info',
  'rejected',
  'deferred',
];

/** 任务状态机：draft → open → claimed → submitted → accepted → closed；rework 为打回分支。 */
export const TASK_STATUSES = [
  'draft',
  'open',
  'claimed',
  'submitted',
  'rework',
  'accepted',
  'closed',
  'cancelled',
];

/** 认领状态：active 为当前持有；released/completed/expired 保留历史。 */
export const CLAIM_STATUSES = ['active', 'released', 'completed', 'expired'];

/** 评审结论：confirm 通过、reject 打回、needs_info 待补充信息。 */
export const REVIEW_CONCLUSIONS = ['confirm', 'reject', 'needs_info'];

/** 决定结论 → 需求状态。 */
export const DECISION_STATUS_MAP = {
  accepted: 'accepted',
  relevelled: 'accepted',
  needs_info: 'needs_info',
  rejected: 'rejected',
  deferred: 'needs_info',
};

/** 主干变更状态机：proposed → confirmed → in_effect → closed。 */
export const TRUNK_CHANGE_STATUSES = ['proposed', 'confirmed', 'in_effect', 'closed'];

/** 影响对象类型。 */
export const IMPACT_TARGET_TYPES = ['task', 'submission', 'document', 'test', 'other'];

/** 影响评估状态；to_check（待检查）与 not_affected（确认无影响）必须区分。 */
export const IMPACT_ASSESSMENT_STATUSES = ['to_check', 'affected', 'not_affected'];

/** 影响处置方式；pending 表示尚未处置。 */
export const IMPACT_RESOLUTIONS = ['continue', 'adjust', 'revalidate', 'obsolete', 'pending'];

/** AI 建议类型：评估建议 / 任务拆解草稿 / 影响候选。 */
export const AI_SUGGESTION_KINDS = [
  'assessment',
  'task_plan',
  'impact',
  'contract_orchestration',
  'judgment_split',
  'memory_brief',
  'memory_lookup',
  'memory_chat',
  'agent_draft',
];

/** 约定包 / 编排模板共用版本状态。 */
export const VERSIONED_DEFINITION_STATUSES = ['draft', 'active', 'superseded', 'retired'];
export const CONVENTION_PACK_SCOPES = ['team', 'project'];
export const CONVENTION_RULE_SEVERITIES = ['must', 'should', 'preference'];

/**
 * 项目术语表的范围：这是「谁的」说法。
 * 读取权重从高到低：project（本项目专有）> team（团队通用）> industry（行业通用，如 SL323-2011）。
 * 不用 is_* 布尔：三值枚举比布尔多表达一层，且避免 PG 方言按 is_* 约定把列当布尔。
 */
export const PROJECT_GLOSSARY_SCOPES = ['project', 'team', 'industry'];
export const PROJECT_GLOSSARY_STATUSES = ['active', 'retired'];

/**
 * 项目模型清单的模型类型：够分类就行，不追求穷举；新增值走 ensureCheckValues。
 * 与 llm_models（AI 模型配置）、data_assets.kind='model'（模型数据文件）都不是一回事。
 */
export const PROJECT_MODEL_KINDS = [
  'rainfall_runoff',
  'routing',
  'reservoir_dispatch',
  'water_quality',
  'groundwater',
  'hydraulic',
  'statistical',
  'other',
];
export const PROJECT_MODEL_STATUSES = ['active', 'retired'];

/** 项目制品（T13）：API 契约是文档与 Mock 的唯一事实源。 */
export const ARTIFACT_TYPES = [
  'api_contract',
  'api_document',
  'mock_definition',
  'document',
  'schema',
  'test_report',
];
export const ARTIFACT_STATUSES = ['draft', 'published', 'superseded', 'retired'];
