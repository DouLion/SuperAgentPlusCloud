<script setup>
// L3 项目决策记忆。
// 这一层不走 components/MemoryLayerPanel.vue：/memory/layer-items 对 decision 层返回空清单
// （该接口只覆盖能从中心登记直接列举的层），L3 的字段也跟 L6 不同，所以这里直连 /decision-memories。
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import PageShell from '../../../components/PageShell.vue';
import Panel from '../../../components/Panel.vue';
import FilterBar from '../../../components/FilterBar.vue';
import EmptyState from '../../../components/EmptyState.vue';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';

const SCOPE_TEXT = {
  project: '仅本项目',
  team: '团队共享',
  industry: '行业通用',
  platform: '平台共享',
};
const STATUS_TEXT = {
  active: '当前有效',
  superseded: '已被替代',
  retired: '已退役',
};
const STATUS_TAG = {
  active: 'success',
  superseded: 'info',
  retired: 'warning',
};

const route = useRoute();
const projectId = computed(() => String(route.query.project_id || ''));

const rows = ref([]);
const loading = ref(false);
const saving = ref(false);
const error = ref('');

const filters = reactive({ q: '', scope: '', status: 'active' });
// 该接口只收 limit（上限 100），没有 page / page_size，也没有总数；
// 因此一次取回本项目全部决策，分页在前端做。
const page = ref(1);
const pageSize = ref(10);

const dialogVisible = ref(false);
const editingId = ref('');
const form = reactive({
  title: '',
  decision: '',
  rationale: '',
  rejected: '',
  evidence: '',
  scope: 'project',
  status: 'active',
});

const total = computed(() => rows.value.length);
const pagedRows = computed(() =>
  rows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value),
);

/** 后端把「被否方案 / 证据」存成字符串数组，表单里一行一条。 */
function toLines(value) {
  return Array.isArray(value) ? value.join('\n') : '';
}

function fromLines(text) {
  return String(text || '')
    .split('\n')
    .map((one) => one.trim())
    .filter(Boolean);
}

async function load() {
  if (!projectId.value) return;
  loading.value = true;
  error.value = '';
  try {
    const query = { project_id: projectId.value, limit: 100 };
    const keyword = filters.q.trim();
    if (keyword) {
      // 检索接口只认 q + project_id：scope 在这里收窄；status 它写死为「当前有效」，
      // 所以关键词搜索不会带出已被替代的历史，选「全部」也不生效。
      query.q = keyword;
    } else {
      if (filters.scope) query.scope = filters.scope;
      // 默认只看当前有效；选「全部」才把已被替代的历史一起取回来。
      if (filters.status === 'all') query.include_superseded = 'true';
    }
    const data = await api.listDecisionMemories(query);
    let items = data.items ?? [];
    if (keyword && filters.scope) {
      items = items.filter((one) => one.scope === filters.scope);
    }
    rows.value = items;
    page.value = 1;
  } catch (err) {
    rows.value = [];
    error.value = errorMessage(err, '加载决策记忆失败');
  } finally {
    loading.value = false;
  }
}

function resetFilters() {
  filters.q = '';
  filters.scope = '';
  filters.status = 'active';
  load();
}

function openCreate() {
  editingId.value = '';
  form.title = '';
  form.decision = '';
  form.rationale = '';
  form.rejected = '';
  form.evidence = '';
  form.scope = 'project';
  form.status = 'active';
  dialogVisible.value = true;
}

function openEdit(row) {
  editingId.value = row.decision_id;
  form.title = row.title || '';
  form.decision = row.decision || '';
  form.rationale = row.rationale || '';
  form.rejected = toLines(row.rejected);
  form.evidence = toLines(row.evidence);
  form.scope = row.scope || 'project';
  form.status = row.status || 'active';
  dialogVisible.value = true;
}

async function save() {
  if (!form.title.trim() || !form.decision.trim() || !form.rationale.trim()) {
    ElMessage.warning('标题、决定、理由都是必填');
    return;
  }
  saving.value = true;
  try {
    const payload = {
      title: form.title.trim(),
      decision: form.decision.trim(),
      rationale: form.rationale.trim(),
      rejected: fromLines(form.rejected),
      evidence: fromLines(form.evidence),
      scope: form.scope,
    };
    if (editingId.value) {
      payload.status = form.status;
      await api.updateDecisionMemory(editingId.value, payload);
      ElMessage.success('已保存');
    } else {
      payload.project_id = projectId.value;
      const created = await api.createDecisionMemory(payload);
      // 同项目下标题相同不会新建，而是把已有那条带回来；要提示清楚，别让人以为存进去了。
      if (created?.duplicate_of) {
        ElMessage.warning(created.duplicate_note || '已有标题相同的决策，未新建');
      } else {
        ElMessage.success('已新建');
      }
    }
    dialogVisible.value = false;
    await load();
  } catch (err) {
    error.value = errorMessage(err, '保存失败');
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <PageShell
    title="L3 项目决策记忆"
    subtitle="项目级决定、理由与被否方案；改相关文件或任务前先查这一层"
  >
    <template #actions>
      <el-button size="small" @click="load">刷新</el-button>
      <el-button size="small" type="primary" @click="openCreate">新建决策</el-button>
    </template>

    <div v-loading="loading" class="decision-page">
      <el-alert
        v-if="error"
        type="error"
        show-icon
        :closable="false"
        :title="error"
        class="decision-page__error"
      />

      <FilterBar @search="load" @reset="resetFilters">
        <el-input
          v-model="filters.q"
          size="small"
          clearable
          placeholder="搜索标题 / 决定 / 理由 / 被否方案 / 证据"
          style="width: 320px"
          @keyup.enter="load"
        />
        <el-select
          v-model="filters.scope"
          size="small"
          clearable
          placeholder="全部范围"
          style="width: 140px"
        >
          <el-option
            v-for="(label, value) in SCOPE_TEXT"
            :key="value"
            :label="label"
            :value="value"
          />
        </el-select>
        <el-select v-model="filters.status" size="small" style="width: 150px">
          <el-option label="当前有效" value="active" />
          <el-option label="全部（含历史）" value="all" />
        </el-select>
        <template #actions>
          <el-button size="small" type="primary" @click="load">查询</el-button>
          <el-button size="small" @click="resetFilters">重置</el-button>
        </template>
      </FilterBar>

      <Panel title="决策清单">
        <template #extra>
          <span class="decision-page__count">共 {{ total }} 条</span>
        </template>

        <el-table :data="pagedRows" size="small" border>
          <el-table-column type="expand" width="40">
            <template #default="{ row }">
              <div class="decision-detail">
                <div class="decision-detail__block">
                  <div class="decision-detail__label">决定</div>
                  <p class="decision-detail__text">{{ row.decision || '—' }}</p>
                </div>
                <div class="decision-detail__block">
                  <div class="decision-detail__label">理由</div>
                  <p class="decision-detail__text">{{ row.rationale || '—' }}</p>
                </div>
                <div class="decision-detail__block">
                  <div class="decision-detail__label">被否方案</div>
                  <ul v-if="row.rejected?.length" class="decision-detail__list">
                    <li v-for="(one, index) in row.rejected" :key="index">{{ one }}</li>
                  </ul>
                  <p v-else class="decision-detail__text">—</p>
                </div>
                <div class="decision-detail__block">
                  <div class="decision-detail__label">证据</div>
                  <ul v-if="row.evidence?.length" class="decision-detail__list">
                    <li v-for="(one, index) in row.evidence" :key="index">{{ one }}</li>
                  </ul>
                  <p v-else class="decision-detail__text">—</p>
                </div>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="标题" min-width="240">
            <template #default="{ row }">
              <span class="decision-page__title">{{ row.title }}</span>
            </template>
          </el-table-column>

          <el-table-column label="决定内容" min-width="320">
            <template #default="{ row }">
              <span class="decision-page__truncate">{{ row.decision }}</span>
            </template>
          </el-table-column>

          <el-table-column label="范围" width="110">
            <template #default="{ row }">{{ SCOPE_TEXT[row.scope] || row.scope }}</template>
          </el-table-column>

          <el-table-column label="状态" width="120">
            <template #default="{ row }">
              <el-tag :type="STATUS_TAG[row.status] || 'info'" size="small" effect="light">
                {{ STATUS_TEXT[row.status] || row.status }}
              </el-tag>
              <el-tag
                v-if="row.is_stale"
                type="warning"
                size="small"
                effect="plain"
                class="decision-page__stale"
              >
                待复核
              </el-tag>
            </template>
          </el-table-column>

          <el-table-column label="更新时间" width="150">
            <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
          </el-table-column>

          <el-table-column label="操作" width="80" fixed="right">
            <template #default="{ row }">
              <el-button size="small" text type="primary" @click="openEdit(row)">编辑</el-button>
            </template>
          </el-table-column>

          <template #empty>
            <EmptyState
              :description="filters.q ? '没有匹配的决策' : '还没有决策记录'"
              height="96px"
            />
          </template>
        </el-table>

        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          class="decision-page__pager"
        />
      </Panel>
    </div>

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑决策' : '新建决策'" width="640px">
      <el-form label-width="80px" size="small">
        <el-form-item label="标题" required>
          <el-input v-model="form.title" placeholder="一句话说清这条决定是什么" />
        </el-form-item>
        <el-form-item label="决定" required>
          <el-input v-model="form.decision" type="textarea" :rows="3" placeholder="定下来了什么" />
        </el-form-item>
        <el-form-item label="理由" required>
          <el-input
            v-model="form.rationale"
            type="textarea"
            :rows="3"
            placeholder="为什么这么定、适用边界在哪"
          />
        </el-form-item>
        <el-form-item label="被否方案">
          <el-input
            v-model="form.rejected"
            type="textarea"
            :rows="2"
            placeholder="每行一条：被否掉的方案与原因"
          />
        </el-form-item>
        <el-form-item label="证据">
          <el-input
            v-model="form.evidence"
            type="textarea"
            :rows="2"
            placeholder="每行一条：文件、提交、测试或任务"
          />
        </el-form-item>
        <el-form-item label="范围">
          <el-select v-model="form.scope" style="width: 100%">
            <el-option
              v-for="(label, value) in SCOPE_TEXT"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="editingId" label="状态">
          <el-select v-model="form.status" style="width: 100%">
            <el-option label="当前有效" value="active" />
            <el-option label="已被替代" value="superseded" />
            <el-option label="已退役" value="retired" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button size="small" @click="dialogVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </PageShell>
</template>

<style scoped>
.decision-page {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}

.decision-page__error {
  margin-bottom: var(--sap-gap);
}

.decision-page__count {
  font-size: var(--sap-font-sm);
  color: var(--sap-muted);
}

.decision-page__title {
  font-weight: 600;
  color: var(--sap-text);
}

/* 列表里只露两行，全文在展开行看 */
.decision-page__truncate {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  color: var(--sap-text-2);
}

.decision-page__stale {
  margin-left: var(--sap-gap);
}

.decision-page__pager {
  justify-content: flex-end;
}

.decision-detail {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding: var(--sap-gap) var(--sap-pad);
  background: var(--sap-bg-inset);
  border-radius: var(--sap-radius-sm);
}

.decision-detail__block {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.decision-detail__label {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

.decision-detail__text {
  margin: 0;
  font-size: var(--sap-font-sm);
  line-height: 1.6;
  color: var(--sap-text-2);
  white-space: pre-wrap;
}

.decision-detail__list {
  margin: 0;
  padding-left: var(--sap-pad);
  font-size: var(--sap-font-sm);
  line-height: 1.6;
  color: var(--sap-text-2);
}
</style>
