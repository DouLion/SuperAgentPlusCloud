// 当前主体（actor）与项目工作区上下文的统一读写入口。
// 面板不强制登录：actor 存在本地 localStorage，其他页面只通过这里读写，不再各自读键。
// 只依赖 vue 的响应式，不引入新依赖。
import { computed, reactive } from 'vue';
import { api } from './api.js';

/** 当前主体键（P0 契约：选择后写 localStorage.sap.actorId）。 */
export const ACTOR_STORAGE_KEY = 'sap.actorId';

// TaskDetail.vue 仍读 sap.workerId；统一入口写入时同步一份旧键，避免旧页面读到空值。
export const LEGACY_WORKER_KEY = 'sap.workerId';

/** 项目工作区清单文件名与生成命令（P0 契约 §3.5）。 */
export const PROJECT_MANIFEST_FILE = 'sap.project.json';
export const PROJECT_INIT_COMMAND =
  'npm run init:project -- --dir <项目目录> --name <项目名> --id <Center项目ID> --repo <仓库路径>';

const ACTOR_TYPE_TEXT = { human: '人类', agent: 'Agent', system: '系统' };
const ACTOR_TYPE_RANK = { human: 0, agent: 1, service: 2 };

function readStoredActorId() {
  try {
    return localStorage.getItem(ACTOR_STORAGE_KEY) || '';
  } catch {
    // 隐私模式下不可读，按未选择处理。
    return '';
  }
}

/** 模块级共享状态：顶部选择器、Tasks、Settings、通知共用同一份。 */
const store = reactive({
  actorId: readStoredActorId(),
  actors: [],
  // agent_actor_id -> 当前有效委派；只用于展示，不参与权限判断。
  delegations: {},
  loading: false,
  loaded: false,
  error: '',
});

/** 写入当前 actor；空值表示清除。同时同步旧键 sap.workerId。 */
export function setCurrentActor(actorId) {
  const value = String(actorId ?? '').trim();
  store.actorId = value;
  try {
    if (value) {
      localStorage.setItem(ACTOR_STORAGE_KEY, value);
      localStorage.setItem(LEGACY_WORKER_KEY, value);
    } else {
      localStorage.removeItem(ACTOR_STORAGE_KEY);
    }
  } catch {
    // 隐私模式下不可写，忽略即可。
  }
}

/** 清除当前 actor。 */
export function clearCurrentActor() {
  setCurrentActor('');
}

/** 读取 active 主体列表；失败时保留旧列表并记录 error，不抛出。 */
export async function loadActors({ force = false } = {}) {
  if (store.loading) return store.actors;
  if (store.loaded && !force) return store.actors;
  store.loading = true;
  store.error = '';
  try {
    store.actors = (await api.listActors({ status: 'active' })) || [];
    store.loaded = true;
  } catch (err) {
    store.error = err?.message || '加载主体失败';
  } finally {
    store.loading = false;
  }
  return store.actors;
}

/** 当前 actor 对应的 active 主体记录；本地存的 id 不在列表里时返回 null。 */
export function currentActor() {
  return store.actors.find((item) => item.actor_id === store.actorId) || null;
}

/** 主体排序：human → agent → service，同类型按显示名。 */
export function sortActors(actors) {
  return [...(actors || [])].sort((a, b) => {
    const rank = (ACTOR_TYPE_RANK[a.type] ?? 9) - (ACTOR_TYPE_RANK[b.type] ?? 9);
    if (rank !== 0) return rank;
    return String(a.display_name || a.actor_id).localeCompare(
      String(b.display_name || b.actor_id),
      'zh-CN',
    );
  });
}

/** 两条委派谁更该展示：项目级优先，其次有效期更晚。 */
function preferDelegation(prev, next) {
  if (!prev) return true;
  const prevRank = prev.project_id ? 0 : 1;
  const nextRank = next.project_id ? 0 : 1;
  if (prevRank !== nextRank) return nextRank < prevRank;
  return String(next.valid_until || '') > String(prev.valid_until || '');
}

/**
 * 读取委派关系，供 Agent 主体显示“代表谁”。
 * 委派不是权限判断依据；接口失败时静默降级，不影响主体选择。
 */
export async function loadDelegations() {
  try {
    const rows = (await api.listDelegations({})) || [];
    const now = Date.now();
    const map = {};
    for (const row of rows) {
      if (!row.agent_actor_id || row.revoked_at) continue;
      if (row.valid_until && Date.parse(row.valid_until) < now) continue;
      if (!preferDelegation(map[row.agent_actor_id], row)) continue;
      map[row.agent_actor_id] = row;
    }
    store.delegations = map;
  } catch {
    store.delegations = {};
  }
  return store.delegations;
}

/** 取某个 Agent 当前生效的委派；没有返回 null。 */
export function delegationFor(agentId) {
  return store.delegations[agentId] || null;
}

/**
 * 只有一个 active 主体且本地还没选时自动选中，避免首屏卡在“未选择主体”。
 * 有多个主体时不自动选，交给用户明确选择。
 */
export function autoSelectIfSingle() {
  if (store.actorId) return store.actorId;
  if (store.actors.length !== 1) return '';
  setCurrentActor(store.actors[0].actor_id);
  return store.actorId;
}

/** 主体显示名：有 display_name 时带短 ID，便于和他人区分。 */
export function actorLabel(actor) {
  if (!actor) return '';
  const name = actor.display_name || actor.actor_id;
  return actor.display_name ? `${name}（${actor.actor_id}）` : name;
}

/** 主体类型中文文案。 */
export function actorTypeText(actor) {
  return ACTOR_TYPE_TEXT[actor?.type] || actor?.type || '';
}

/** 组合式读取：所有页面共用同一份 store，切换立即全局生效。 */
export function useActor() {
  return {
    actorId: computed(() => store.actorId),
    actor: computed(() => currentActor()),
    actors: computed(() => store.actors),
    loading: computed(() => store.loading),
    loaded: computed(() => store.loaded),
    error: computed(() => store.error),
    delegations: computed(() => store.delegations),
    loadActors,
    loadDelegations,
    delegationFor,
    setCurrentActor,
    clearCurrentActor,
    autoSelectIfSingle,
    currentLabel: computed(() => actorLabel(currentActor())),
  };
}

/** 项目工作区清单字段说明：ProjectList / Settings 共用，避免两处文案漂移。 */
export const PROJECT_WORKSPACE_FIELDS = [
  { key: 'version', label: '清单版本', note: '固定为 1' },
  { key: 'project_id', label: 'Center 项目 ID', note: '--id 为空时为 null，后续再关联' },
  { key: 'name', label: '项目名', note: '--name 指定，默认取目录名' },
  { key: 'repos', label: '代码仓库', note: '--repo 可重复，P0 为数组' },
  { key: 'memory.registry', label: '记忆分层 registry', note: '默认 docs/memory-layers.json' },
  { key: 'memory.profile', label: '记忆读取 profile', note: '默认 default' },
  { key: 'agents', label: '项目内 Agent', note: '数组，由 init:project 生成基线' },
];

/** 生成 sap.project.json 模板文本；overrides 用于填入真实项目信息。 */
export function projectManifestTemplate(overrides = {}) {
  const base = {
    version: 1,
    project_id: null,
    name: '',
    repos: [],
    memory: { registry: 'docs/memory-layers.json', profile: 'default' },
    agents: [],
  };
  return JSON.stringify({ ...base, ...overrides }, null, 2);
}
