<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import {
  formatTime,
  OPTIONS,
  REQUIREMENT_KIND_TEXT,
  REQUIREMENT_KIND_TAG,
  CONCLUSION_TEXT,
  LEVEL_TEXT,
  levelText,
  levelOption,
} from '../../../status.js';
import StatusTag from '../../../components/StatusTag.vue';
import EmptyState from '../../../components/EmptyState.vue';
import FilterBar from '../../../components/FilterBar.vue';
import IdText from '../../../components/IdText.vue';
import { go } from '../../../nav.js';
import { currentActor } from '../../../actor.js';

const route = useRoute();
const router = useRouter();
const projectId = route.query.project_id;

// 列表走后端分页：当前分组的状态过滤 + page/page_size，不前端拉全量再筛。
const rows = ref([]);
const total = ref(0);
const page = ref(1);
// 分页查询一律默认 10 条一页
const pageSize = ref(10);
// 各状态条数（后端 summary 一次返回），分组标签的计数用它
const statusCounts = ref({});
const tasks = ref([]);
const loading = ref(false);
const activeTab = ref('needs_info');
// 列表过滤：关键词 / 类型 / 提出人，和分组状态一起送到后端
const filters = reactive({ q: '', kind: '', author: '' });

const dialogVisible = ref(false);
const submitting = ref(false);
const form = reactive({
  raw_text: '',
  kind: 'issue',
  claimed_level: '',
  claimed_reason: '',
  source_ref: '',
  author: '',
});
const rules = {
  raw_text: [{ required: true, message: '请填写需求原文', trigger: 'blur' }],
};

const GROUPS = [
  { key: 'needs_info', label: '待补充信息', statuses: ['needs_info'] },
  { key: 'pending_assess', label: '待评估', statuses: ['submitted'] },
  { key: 'pending_decision', label: '待决定', statuses: ['assessed'] },
  { key: 'accepted', label: '已接受待安排', statuses: ['accepted'] },
  { key: 'closed', label: '已结束', statuses: ['rejected', 'cancelled'] },
];

/**
 * 每张卡片的下一步：不用点进详情才知道该干什么。
 * focus 对应详情页的区块（original / assessment / decision / tasks）。
 */
const NEXT_STEP = {
  needs_info: { label: '补充信息', focus: 'original' },
  pending_assess: { label: '评估', focus: 'assessment' },
  pending_decision: { label: '决定', focus: 'decision' },
  accepted: { label: '安排处理', focus: 'tasks' },
  closed: { label: '查看记录', focus: '' },
};

const taskCountByRequirement = computed(() => {
  const map = {};
  for (const task of tasks.value) {
    if (!task.requirement_id) continue;
    map[task.requirement_id] = (map[task.requirement_id] || 0) + 1;
  }
  return map;
});

// 右侧详情面板：选中行 + 它的评估与决定（列表只放关键信息，细节在这里看）
const selectedId = ref('');
const detail = ref({ assessments: [], decisions: [] });
const selected = computed(
  () => rows.value.find((one) => one.requirement_id === selectedId.value) || null,
);
const latestAssessment = computed(() => detail.value.assessments.at(-1) || null);
const latestDecision = computed(() => detail.value.decisions.at(-1) || null);

async function selectRow(row) {
  if (!row) return;
  selectedId.value = row.requirement_id;
  detail.value = { assessments: [], decisions: [] };
  try {
    const [assessments, decisions] = await Promise.all([
      api.listAssessments(row.requirement_id).catch(() => []),
      api.listDecisions(row.requirement_id).catch(() => []),
    ]);
    detail.value = { assessments: assessments || [], decisions: decisions || [] };
  } catch {
    // 评估/决定拿不到时，面板只显示列表里已有的字段
  }
}

/** 补记提出人：老数据提交时没记，面板里直接改。 */
async function editAuthor() {
  if (!selected.value) return;
  let author = '';
  try {
    const { value } = await ElMessageBox.prompt('提出人', '修改提出人', {
      inputValue: selected.value.author || '',
      inputPlaceholder: '谁提的这条需求',
      inputValidator: (text) => (text && String(text).trim() ? true : '请填写提出人'),
    });
    author = String(value || '').trim();
  } catch {
    return;
  }
  try {
    await api.updateRequirement(selected.value.requirement_id, { author });
    ElMessage.success('已更新提出人');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '修改提出人失败'));
  }
}

const activeGroup = computed(() => GROUPS.find((one) => one.key === activeTab.value) || GROUPS[0]);

/** 分组计数：该组各状态条数之和。 */
function groupCount(group) {
  return group.statuses.reduce((sum, status) => sum + (statusCounts.value[status] || 0), 0);
}

/** 项目需求总数：各分组计数之和。 */
const totalCount = computed(() => Object.values(statusCounts.value)
  .reduce((sum, count) => sum + Number(count || 0), 0));

/** 等级摘要：只在有等级时占位，没有就什么都不显示。 */
function levelSummary(row) {
  if (!row.claimed_level && !row.final_level) return '';
  return `自报 ${levelText(row.claimed_level)} · 最终 ${levelText(row.final_level)}`;
}

function levelAdjusted(row) {
  return Boolean(row.claimed_level && row.final_level && row.claimed_level !== row.final_level);
}

async function load() {
  if (!projectId) return;
  loading.value = true;
  try {
    const group = activeGroup.value;
    const base = {
      project_id: projectId,
      ...(filters.q.trim() ? { q: filters.q.trim() } : {}),
      ...(filters.kind ? { kind: filters.kind } : {}),
      ...(filters.author.trim() ? { author: filters.author.trim() } : {}),
    };
    const [list, summary, taskRows] = await Promise.all([
      api.listRequirements({
        ...base,
        status: group.statuses.join(','),
        page: page.value,
        page_size: pageSize.value,
      }),
      api.listRequirements({ ...base, summary: 1 }).catch(() => null),
      api.listTasks({ project_id: projectId }).catch(() => []),
    ]);
    rows.value = list?.items || [];
    total.value = Number(list?.total ?? 0);
    if (summary?.by_status) statusCounts.value = summary.by_status;
    tasks.value = taskRows;
    // 关闭当前页最后一条后这一页会空：退回上一页，别停在空白页
    if (!rows.value.length && page.value > 1) {
      page.value -= 1;
      return load();
    }
    // 选中的行不在当前页了就清掉；一进来还没有选中时默认选第一条，面板不空着
    if (selectedId.value && !rows.value.some((one) => one.requirement_id === selectedId.value)) {
      selectedId.value = '';
      detail.value = { assessments: [], decisions: [] };
    }
    if (!selectedId.value && rows.value.length) await selectRow(rows.value[0]);
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载需求失败'));
  } finally {
    loading.value = false;
  }
}

/** 切分组：回到第一页再取数。 */
function onTabChange() {
  page.value = 1;
  load();
}

function onPageSizeChange() {
  page.value = 1;
  load();
}

/** 过滤条件变化：回到第一页再查。 */
function onFilterChange() {
  page.value = 1;
  load();
}

function resetFilters() {
  Object.assign(filters, { q: '', kind: '', author: '' });
  onFilterChange();
}

function openCreate() {  Object.assign(form, {
    raw_text: '',
    kind: 'issue',
    claimed_level: '',
    claimed_reason: '',
    source_ref: '',
    // 提出人默认为当前登录用户，可自行改成别人（代提）
    author: currentActor()?.display_name || '',
  });
  dialogVisible.value = true;
}

async function submitCreate() {
  submitting.value = true;
  try {
    const created = await api.createRequirement({
      project_id: projectId,
      raw_text: form.raw_text,
      kind: form.kind || undefined,
      claimed_level: form.claimed_level || undefined,
      claimed_reason: form.claimed_reason || undefined,
      source_ref: form.source_ref || undefined,
      author: form.author || undefined,
    });
    ElMessage.success(`需求已提交：${created.requirement_id}`);
    dialogVisible.value = false;
    await load();
    go(router, 'requirement-detail', { id: projectId, requirementId: created.requirement_id });
  } catch (err) {
    ElMessage.error(errorMessage(err, '提交需求失败'));
  } finally {
    submitting.value = false;
  }
}

function openDetail(row, focus = '') {
  go(router, 'requirement-detail', {
    id: projectId,
    requirementId: row.requirement_id,
    ...(focus ? { focus } : {}),
  });
}

/**
 * 直接关闭：需求不一定要改代码，判断出不做就当场结掉，别拖着。
 * 走 POST /requirements/:id/decision（conclusion=rejected），确认人后端按当前主体补。
 */
async function closeRequirement(row) {
  let reason = '';
  try {
    const { value } = await ElMessageBox.prompt(`关闭：${row.raw_text}`, '关闭这条需求', {
      inputPlaceholder: '关闭理由（一句话）',
      inputValidator: (text) => (text && String(text).trim() ? true : '请填写理由'),
    });
    reason = String(value || '').trim();
  } catch {
    return;
  }
  try {
    // api.js 里这个方法叫 createDecision（POST /requirements/:id/decision）
    await api.createDecision(row.requirement_id, { conclusion: 'rejected', reason });
    ElMessage.success('已关闭');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '关闭失败'));
  }
}

onMounted(load);
</script>

<template>
  <div class="page requirement-page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">需求工作台</h2>
      </div>
      <el-select v-if="!projectId" v-model="projectId" placeholder="选择项目" style="width: 240px" />
      <!-- 标题行右侧一次放完：总数、刷新、提交，不再单独占一行 -->
      <div class="header-actions">
        <span class="list-total">共 {{ totalCount }} 条需求</span>
        <el-button size="small" @click="load">
          <el-icon><Refresh /></el-icon>
          刷新
        </el-button>
        <el-button type="primary" @click="openCreate">
          <el-icon><Plus /></el-icon>
          提交需求
        </el-button>
      </div>
    </div>

    <EmptyState v-if="!loading && totalCount === 0" description="该项目还没有需求">
      <el-button type="primary" plain @click="openCreate">提交第一条需求</el-button>
    </EmptyState>

    <template v-else>
    <el-tabs v-model="activeTab" @tab-change="onTabChange">
      <el-tab-pane
        v-for="group in GROUPS"
        :key="group.key"
        :name="group.key"
        :label="`${group.label}（${groupCount(group)}）`"
      />
    </el-tabs>

    <FilterBar class="list-filter">
      <el-input
        v-model="filters.q"
        size="small"
        clearable
        placeholder="搜索需求原文或标识"
        style="width: 240px"
        @keyup.enter="onFilterChange"
        @clear="onFilterChange"
      />
      <el-select
        v-model="filters.kind"
        size="small"
        clearable
        placeholder="类型"
        style="width: 140px"
        @change="onFilterChange"
      >
        <el-option
          v-for="value in OPTIONS.requirementKinds"
          :key="value"
          :label="REQUIREMENT_KIND_TEXT[value] || value"
          :value="value"
        />
      </el-select>
      <el-input
        v-model="filters.author"
        size="small"
        clearable
        placeholder="提出人"
        style="width: 160px"
        @keyup.enter="onFilterChange"
        @clear="onFilterChange"
      />
      <template #actions>
        <el-button size="small" type="primary" @click="onFilterChange">查询</el-button>
        <el-button size="small" text @click="resetFilters">重置</el-button>
      </template>
    </FilterBar>

    <!-- 左列表只放关键信息，右面板放细节：不靠列表一行塞全部字段 -->
    <div class="workbench">
      <section class="workbench__list">
        <div class="workbench__table">
          <el-table
            v-loading="loading"
            :data="rows"
            height="100%"
            row-key="requirement_id"
            class="requirement-table"
            :row-class-name="({ row }) => (row.requirement_id === selectedId ? 'is-selected-row' : '')"
            @row-click="selectRow"
          >
            <el-table-column label="需求" min-width="280">
              <template #default="{ row }">
                <span class="req-cell__text" :title="row.raw_text">{{ row.raw_text }}</span>
              </template>
            </el-table-column>
            <el-table-column label="类型" width="90">
              <template #default="{ row }">
                <el-tag size="small" effect="plain" :type="REQUIREMENT_KIND_TAG[row.kind] || 'info'">
                  {{ REQUIREMENT_KIND_TEXT[row.kind] || row.kind }}
                </el-tag>
              </template>
            </el-table-column>
            <!-- 只有「已结束」组有两种状态，这时才需要状态列 -->
            <el-table-column v-if="activeGroup.statuses.length > 1" label="状态" width="100">
              <template #default="{ row }">
                <StatusTag group="requirement" :value="row.status" />
              </template>
            </el-table-column>
            <el-table-column label="提出人" width="110">
              <template #default="{ row }">{{ row.author || '—' }}</template>
            </el-table-column>
            <el-table-column label="提交时间" width="150">
              <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="140" fixed="right">
              <template #default="{ row }">
                <el-button
                  size="small"
                  text
                  type="primary"
                  @click.stop="openDetail(row, NEXT_STEP[activeTab].focus)"
                >
                  {{ NEXT_STEP[activeTab].label }}
                </el-button>
                <el-button
                  v-if="activeTab !== 'closed'"
                  size="small"
                  text
                  @click.stop="closeRequirement(row)"
                >
                  关闭
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <EmptyState :description="`${activeGroup.label}：暂无需求`" :height="'96px'" />
            </template>
          </el-table>
        </div>

        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          class="list-pager"
          @current-change="load"
          @size-change="onPageSizeChange"
        />
      </section>

      <aside class="workbench__detail">
        <EmptyState v-if="!selected" description="点左侧一条需求，这里显示它的细节" :height="'160px'" />
        <template v-else>
          <div class="detail-head">
            <StatusTag group="requirement" :value="selected.status" />
            <el-button size="small" text type="primary" @click="openDetail(selected)">
              打开完整记录
            </el-button>
          </div>

          <p class="detail-text">{{ selected.raw_text }}</p>

          <dl class="detail-facts">
            <dt>标识</dt>
            <dd><IdText :id="selected.requirement_id" /></dd>
            <dt>类型</dt>
            <dd>{{ REQUIREMENT_KIND_TEXT[selected.kind] || selected.kind }}</dd>
            <dt>提出人</dt>
            <dd>
              {{ selected.author || '—' }}
              <el-button size="small" text type="primary" @click="editAuthor">修改</el-button>
            </dd>
            <dt>提交时间</dt>
            <dd>{{ formatTime(selected.created_at) }}</dd>
            <dt>来源</dt>
            <dd>{{ selected.source_ref || '—' }}</dd>
            <dt>自报等级</dt>
            <dd>{{ levelText(selected.claimed_level) }}</dd>
            <dt>最终等级</dt>
            <dd>{{ levelText(selected.final_level) }}</dd>
          </dl>

          <div v-if="selected.claimed_reason" class="detail-block">
            <div class="detail-block__title">自报理由</div>
            <div>{{ selected.claimed_reason }}</div>
          </div>

          <div v-if="latestAssessment" class="detail-block">
            <div class="detail-block__title">评估</div>
            <div>{{ levelText(latestAssessment.assessed_level) }} · {{ latestAssessment.assessor_type }}</div>
            <div class="muted">{{ formatTime(latestAssessment.created_at) }}</div>
          </div>

          <div v-if="latestDecision" class="detail-block">
            <div class="detail-block__title">决定</div>
            <div>
              {{ CONCLUSION_TEXT[latestDecision.conclusion] || latestDecision.conclusion }}
              <span v-if="latestDecision.final_level" class="muted">
                最终 {{ levelText(latestDecision.final_level) }}
              </span>
            </div>
            <div v-if="latestDecision.reason" class="muted">{{ latestDecision.reason }}</div>
            <div class="muted">
              {{ latestDecision.confirmed_by || '—' }} · {{ formatTime(latestDecision.confirmed_at) }}
            </div>
          </div>

          <div class="detail-block">
            <div class="detail-block__title">处理安排</div>
            <div>
              {{ taskCountByRequirement[selected.requirement_id] || 0 }} 条任务
              <span
                v-if="activeTab === 'accepted' && !taskCountByRequirement[selected.requirement_id]"
                class="muted"
              >
                （尚未安排处理）
              </span>
            </div>
          </div>

          <div class="detail-actions">
            <el-button type="primary" plain size="small" @click="openDetail(selected, NEXT_STEP[activeTab].focus)">
              {{ NEXT_STEP[activeTab].label }}
            </el-button>
            <el-button v-if="activeTab !== 'closed'" size="small" @click="closeRequirement(selected)">
              关闭
            </el-button>
          </div>
        </template>
      </aside>
    </div>
    </template>

    <el-dialog v-model="dialogVisible" title="提交需求" width="560px">
      <el-form :model="form" :rules="rules" label-width="96px">
        <el-form-item label="需求原文" prop="raw_text">
          <el-input v-model="form.raw_text" type="textarea" :rows="4" placeholder="需求原话" />
        </el-form-item>
        <el-form-item label="需求类型">
          <el-select v-model="form.kind" style="width: 100%">
            <el-option
              v-for="value in OPTIONS.requirementKinds"
              :key="value"
              :label="REQUIREMENT_KIND_TEXT[value] || value"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="自报等级">
          <el-select v-model="form.claimed_level" clearable placeholder="等级">
            <el-option
              v-for="value in OPTIONS.assessmentLevels"
              :key="value"
              :label="levelOption(value)"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="自报理由">
          <el-input v-model="form.claimed_reason" placeholder="理由" />
        </el-form-item>
        <el-form-item label="来源">
          <el-input v-model="form.source_ref" placeholder="例：甲方张工口头 / 周会纪要 / 某文档" />
        </el-form-item>
        <el-form-item label="提出人">
          <el-input v-model="form.author" placeholder="默认当前登录用户，代提时可改" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitCreate">提交</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.list-total {
  font-size: 12px;
  color: var(--sap-text-secondary);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.requirement-table {
  --el-table-border-color: var(--sap-border-soft);
  --el-table-header-bg-color: transparent;
  --el-table-row-hover-bg-color: var(--sap-bg-hover);
  background: transparent;
}

.req-cell__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.list-pager {
  margin-top: 12px;
  justify-content: flex-end;
}

.list-filter {
  margin-bottom: 12px;
}

/* 左列表 + 右详情：列表只放关键信息，细节在右侧面板看 */
/* 整页撑满：列表占满剩余高度，表格内部滚动，下面不留空 */
.requirement-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.workbench {
  display: flex;
  align-items: stretch;
  gap: 16px;
  flex: 1 1 auto;
  min-height: 0;
}

.workbench__list {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.workbench__table {
  flex: 1 1 auto;
  min-height: 200px;
}

.workbench__detail {
  flex: 0 0 380px;
  overflow-y: auto;
  padding: 16px;
  background: var(--sap-bg-card);
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius);
}

.detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.detail-text {
  margin: 12px 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--sap-text);
}

.detail-facts {
  display: grid;
  grid-template-columns: 76px 1fr;
  gap: 6px 8px;
  margin: 0;
  font-size: 13px;
}

.detail-facts dt {
  color: var(--sap-text-secondary);
}

.detail-facts dd {
  margin: 0;
  color: var(--sap-text);
}

.detail-block {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--sap-border-soft);
  font-size: 13px;
}

.detail-block__title {
  margin-bottom: 4px;
  font-weight: 600;
  color: var(--sap-text);
}

.detail-actions {
  display: flex;
  gap: 8px;
  margin-top: 16px;
}

:deep(.is-selected-row > td) {
  background: var(--sap-primary-soft);
}

@media (max-width: 1199px) {
  .requirement-page {
    height: auto;
  }

  .workbench {
    flex-direction: column;
  }

  .workbench__table {
    min-height: 320px;
  }

  .workbench__detail {
    flex: none;
    width: 100%;
    overflow: visible;
  }
}
</style>
