<script setup>
// 模型中转站 · 来源管控页。
// 上半：成员内网 IP 白名单（每人最多 2 个固定 IP）。
// 下半：中转站调用统计（按成员聚合调用次数、token 总量、最近调用）。
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import PageShell from '../../../components/PageShell.vue';
import Panel from '../../../components/Panel.vue';
import EmptyState from '../../../components/EmptyState.vue';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';

const loading = ref(false);
const adding = ref(false);
const removingId = ref('');
const error = ref('');
const ips = ref([]);
const members = ref([]);
const usage = ref({ totals: {}, by_actor: [] });
const days = ref(30);

const form = reactive({ actor_id: '', ip: '', label: '' });

const totals = computed(() => usage.value.totals ?? {});
const byActor = computed(() => usage.value.by_actor ?? []);

/** 千分位数字：token 量级大，裸数字不好读。 */
function fmtNum(value) {
  return Number(value || 0).toLocaleString('zh-CN');
}

async function loadIps() {
  const data = await api.listActorIps();
  ips.value = data.items ?? [];
}

async function loadUsage() {
  usage.value = await api.getLlmUsage(days.value ? { days: days.value } : {});
}

async function loadMembers() {
  const data = await api.listMembers({ page: 1, page_size: 100 });
  members.value = (data.items ?? []).filter((one) => one.type === 'human' && one.status === 'active');
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    await Promise.all([loadIps(), loadUsage(), loadMembers()]);
  } catch (err) {
    error.value = errorMessage(err, '加载来源管控数据失败');
  } finally {
    loading.value = false;
  }
}

function resetForm() {
  form.actor_id = '';
  form.ip = '';
  form.label = '';
}

async function addIp() {
  if (!form.actor_id) {
    ElMessage.warning('请先选择成员');
    return;
  }
  const ip = form.ip.trim();
  if (!ip) {
    ElMessage.warning('请填写固定 IP，如 10.0.0.11');
    return;
  }
  adding.value = true;
  try {
    const data = await api.addActorIp({ actor_id: form.actor_id, ip, label: form.label.trim() || undefined });
    ElMessage.success(data.ip?.created === false ? '这个 IP 已经登记过了' : '已登记固定 IP');
    resetForm();
    await Promise.all([loadIps(), loadUsage()]);
  } catch (err) {
    ElMessage.error(errorMessage(err, '登记失败'));
  } finally {
    adding.value = false;
  }
}

async function removeIp(row) {
  try {
    await ElMessageBox.confirm(
      `删除 ${row.display_name} 的固定 IP ${row.ip}？删除后该来源会被拦截。`,
      '删除登记',
      { type: 'warning' },
    );
  } catch {
    return;
  }
  removingId.value = row.ip_id;
  try {
    await api.removeActorIp(row.ip_id);
    ElMessage.success('已删除');
    await loadIps();
  } catch (err) {
    ElMessage.error(errorMessage(err, '删除失败'));
  } finally {
    removingId.value = '';
  }
}

function changeDays() {
  loadUsage().catch((err) => {
    error.value = errorMessage(err, '加载调用统计失败');
  });
}

onMounted(load);
</script>

<template>
  <PageShell
    title="来源管控"
    subtitle="成员固定内网 IP 与模型中转站调用统计"
    v-loading="loading"
  >
    <template #actions>
      <el-button size="small" @click="load">刷新</el-button>
    </template>

    <el-alert v-if="error" type="error" show-icon :closable="false" :title="error" class="ipguard__alert" />

    <Panel title="登记固定 IP">
      <div class="ipguard__form">
        <el-select
          v-model="form.actor_id"
          filterable
          clearable
          placeholder="选择成员"
          size="small"
          class="ipguard__member"
        >
          <el-option
            v-for="one in members"
            :key="one.actor_id"
            :label="one.org ? `${one.display_name}（${one.org}）` : one.display_name"
            :value="one.actor_id"
          />
        </el-select>
        <el-input v-model="form.ip" size="small" placeholder="固定 IP，如 10.0.0.11" class="ipguard__ip" />
        <el-input v-model="form.label" size="small" placeholder="备注，如 工位 / 家里" class="ipguard__label" />
        <el-button size="small" type="primary" :loading="adding" @click="addIp">登记</el-button>
      </div>
      <p class="ipguard__hint">
        每个成员最多登记 2 个固定 IP；没登记过的成员首次调用会自动登记，之后只放行白名单内的来源。
      </p>
    </Panel>

    <Panel title="成员 IP 白名单">
      <template #extra>
        <span class="ipguard__count">共 {{ ips.length }} 条</span>
      </template>
      <el-table :data="ips" size="small">
        <el-table-column label="成员" width="120" prop="display_name" show-overflow-tooltip />
        <el-table-column label="组织" width="120">
          <template #default="{ row }">{{ row.org || '—' }}</template>
        </el-table-column>
        <el-table-column label="固定 IP" min-width="140">
          <template #default="{ row }"><span class="ipguard__mono">{{ row.ip }}</span></template>
        </el-table-column>
        <el-table-column label="备注" min-width="140">
          <template #default="{ row }">
            <el-tag v-if="row.label" size="small" effect="plain" type="info">{{ row.label }}</el-tag>
            <span v-else class="ipguard__muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="登记时间" width="150">
          <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="90">
          <template #default="{ row }">
            <el-button
              size="small"
              text
              type="danger"
              :loading="removingId === row.ip_id"
              @click="removeIp(row)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <EmptyState v-if="!ips.length" description="还没有登记固定 IP：成员首次调用会自动登记" />
    </Panel>

    <div class="ipguard__stats">
      <div class="ipguard__stat">
        <span class="ipguard__stat-value">{{ fmtNum(totals.calls) }}</span>
        <span class="ipguard__stat-label">调用次数</span>
      </div>
      <div class="ipguard__stat">
        <span class="ipguard__stat-value">{{ fmtNum(totals.tokens) }}</span>
        <span class="ipguard__stat-label">token 总量</span>
      </div>
      <div class="ipguard__stat">
        <span class="ipguard__stat-value">{{ fmtNum(totals.actors) }}</span>
        <span class="ipguard__stat-label">调用过的成员</span>
      </div>
      <div class="ipguard__stat">
        <span class="ipguard__stat-value">{{ formatTime(totals.last_used_at) }}</span>
        <span class="ipguard__stat-label">最近调用</span>
      </div>
    </div>

    <Panel title="调用统计">
      <template #extra>
        <el-radio-group v-model="days" size="small" @change="changeDays">
          <el-radio-button :value="7">近 7 天</el-radio-button>
          <el-radio-button :value="30">近 30 天</el-radio-button>
          <el-radio-button :value="90">近 90 天</el-radio-button>
          <el-radio-button :value="0">全部</el-radio-button>
        </el-radio-group>
      </template>
      <el-table :data="byActor" size="small">
        <el-table-column label="成员" width="140">
          <template #default="{ row }">{{ row.display_name || '未知成员' }}</template>
        </el-table-column>
        <el-table-column label="组织" width="120">
          <template #default="{ row }">{{ row.org || '—' }}</template>
        </el-table-column>
        <el-table-column label="调用次数" width="110">
          <template #default="{ row }">{{ fmtNum(row.calls) }}</template>
        </el-table-column>
        <el-table-column label="token 总量" width="130">
          <template #default="{ row }">{{ fmtNum(row.tokens) }}</template>
        </el-table-column>
        <el-table-column label="输入 / 输出 token" min-width="170">
          <template #default="{ row }">
            <span class="ipguard__muted">{{ fmtNum(row.prompt_tokens) }} / {{ fmtNum(row.completion_tokens) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="用过的来源 IP" min-width="150">
          <template #default="{ row }">
            <span class="ipguard__mono">{{ row.ips || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="最近调用" width="150">
          <template #default="{ row }">{{ formatTime(row.last_used_at) }}</template>
        </el-table-column>
      </el-table>
      <EmptyState v-if="!byActor.length" description="这个时间范围内还没有模型调用记录" />
    </Panel>
  </PageShell>
</template>

<style scoped>
.ipguard__alert {
  margin-bottom: var(--sap-gap);
}

.ipguard__form {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sap-gap);
}

.ipguard__member {
  width: 220px;
}

.ipguard__ip {
  width: 200px;
}

.ipguard__label {
  width: 200px;
}

.ipguard__hint {
  margin: 0;
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

.ipguard__count {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

.ipguard__mono {
  font-family: Consolas, Monaco, monospace;
  font-size: var(--sap-font-xs);
}

.ipguard__muted {
  color: var(--sap-muted);
}

/* 色块承载结构，不用线条分隔 */
.ipguard__stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--sap-gap);
}

.ipguard__stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--sap-pad);
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
}

.ipguard__stat-value {
  font-size: var(--sap-font-xl);
  font-weight: 600;
  color: var(--sap-text);
}

.ipguard__stat-label {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

@media (max-width: 900px) {
  .ipguard__stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>