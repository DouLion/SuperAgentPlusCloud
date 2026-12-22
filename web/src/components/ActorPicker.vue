// 顶部当前主体选择器：从 GET /actors?status=active 读 active 主体，切换后写 localStorage.sap.actorId。
// 排序 human → agent → service；Agent 额外显示委派关系（代表谁）。
// 无 actor 时显示「未选择主体」，并可跳到 /agents。
<script setup>
import { computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { actorLabel, actorTypeText, useActor } from '../actor.js';
import { shortId } from '../ids.js';

defineProps({
  size: { type: String, default: 'small' },
});

const router = useRouter();
const {
  actorId,
  actor,
  actors,
  loading,
  error,
  loadActors,
  loadDelegations,
  delegationFor,
  setCurrentActor,
  autoSelectIfSingle,
} = useActor();

const MANAGE_COMMAND = '__manage__';

/** 排序后的主体列表：human → agent → service，同类型按显示名。 */
const sortedActors = computed(() => [...actors.value].sort(compareActors));

const TYPE_RANK = { human: 0, agent: 1, service: 2 };

function compareActors(a, b) {
  const rank = (TYPE_RANK[a.type] ?? 9) - (TYPE_RANK[b.type] ?? 9);
  if (rank !== 0) return rank;
  return String(a.display_name || a.actor_id).localeCompare(
    String(b.display_name || b.actor_id),
    'zh-CN',
  );
}

const typeText = computed(() => actorTypeText(actor.value));

const label = computed(() => {
  if (actor.value) return actorLabel(actor.value);
  if (actorId.value) return `${shortId(actorId.value)}（非 active）`;
  return '未选择主体';
});

const empty = computed(() => !actorId.value);

onMounted(async () => {
  await loadActors();
  autoSelectIfSingle();
  // 只有存在 Agent 主体时才拉委派，避免无谓请求。
  if (actors.value.some((item) => item.type === 'agent')) loadDelegations();
});

/** Agent 的委派关系文案；无委派或不是 Agent 时返回空串。 */
function delegationText(item) {
  if (item.type !== 'agent') return '';
  const delegation = delegationFor(item.actor_id);
  if (!delegation) return '';
  const principal = actors.value.find((row) => row.actor_id === delegation.on_behalf_of);
  const who = principal ? principal.display_name : shortId(delegation.on_behalf_of || '');
  const scope = delegation.project_id ? `项目 ${shortId(delegation.project_id)}` : '全项目';
  const until = delegation.valid_until ? `至 ${String(delegation.valid_until).slice(0, 10)}` : '';
  return `代表 ${who}　${scope}${until ? `　${until}` : ''}`;
}

function select(command) {
  if (command === MANAGE_COMMAND) {
    router.push({ name: 'agents' });
    return;
  }
  const target = actors.value.find((item) => item.actor_id === command);
  if (!target || target.actor_id === actorId.value) return;
  setCurrentActor(target.actor_id);
  ElMessage.success(`当前主体：${actorLabel(target)}`);
}

function retry() {
  loadActors({ force: true });
}
</script>

<template>
  <el-dropdown trigger="click" @command="select">
    <span
      class="actor-picker"
      :class="{ 'actor-picker--empty': empty, 'actor-picker--error': !!error && !actors.length }"
      :title="label"
    >
      <el-icon><User /></el-icon>
      <span class="actor-picker__label">{{ loading && !actors.length ? '加载主体…' : label }}</span>
      <el-tag v-if="actor && typeText" size="small" effect="plain" class="actor-picker__type">
        {{ typeText }}
      </el-tag>
      <el-icon v-if="error && !actors.length"><WarningFilled /></el-icon>
      <el-icon v-else><ArrowDown /></el-icon>
    </span>

    <template #dropdown>
      <el-dropdown-menu class="actor-menu">
        <div v-if="loading && !actors.length" class="actor-menu__hint">正在加载主体…</div>

        <div v-else-if="error && !actors.length" class="actor-menu__hint">
          <span>主体加载失败：{{ error }}</span>
          <el-button size="small" link type="primary" @click="retry">重试</el-button>
        </div>

        <template v-else>
          <el-dropdown-item
            v-for="item in sortedActors"
            :key="item.actor_id"
            :command="item.actor_id"
            :disabled="item.actor_id === actorId"
          >
            <div class="actor-menu__row">
              <span class="actor-menu__name">{{ item.display_name }}</span>
              <el-tag v-if="actorTypeText(item)" size="small" effect="plain" class="actor-menu__tag">
                {{ actorTypeText(item) }}
              </el-tag>
              <span class="actor-menu__id">{{ shortId(item.actor_id) }}</span>
            </div>
            <div v-if="delegationText(item)" class="actor-menu__delegation">
              {{ delegationText(item) }}
            </div>
          </el-dropdown-item>

          <el-dropdown-item v-if="!actors.length" disabled>没有 active 主体</el-dropdown-item>

          <el-dropdown-item divided :command="MANAGE_COMMAND">
            管理主体（主体与在线状态）
          </el-dropdown-item>
        </template>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<style scoped>
.actor-picker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border: 1px solid var(--sap-border);
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
  font-size: 13px;
  max-width: 300px;
  transition: border-color 0.15s ease;
}

.actor-picker:hover {
  border-color: var(--sap-primary);
}

.actor-picker--empty {
  color: var(--sap-warning);
  border-color: var(--sap-warning);
  border-style: dashed;
}

.actor-picker--error {
  color: var(--sap-danger);
  border-color: var(--sap-danger);
}

.actor-picker__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.actor-picker__type {
  flex-shrink: 0;
}

.actor-menu__hint {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  font-size: 13px;
  color: var(--sap-muted);
}

.actor-menu__row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.actor-menu__name {
  font-size: 13px;
}

.actor-menu__id {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  color: var(--sap-muted);
}

.actor-menu__tag {
  flex-shrink: 0;
}

.actor-menu__delegation {
  margin-top: 2px;
  font-size: 12px;
  color: var(--sap-muted);
}
</style>
