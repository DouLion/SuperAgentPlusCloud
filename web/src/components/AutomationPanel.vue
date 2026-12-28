<script setup>
// 自动化任务面板：平台侧与项目侧共用一套（差别只在 scope 与归属项目）。
//
// 任务有两种执行方式：
//   · 定时运行：按规则到点由 Center 自己跑一次，也允许手动「立即运行一次」；
//   · 临时手动运行：没有规则，只由人工点「立即运行」。
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../api.js';
import { formatTime } from '../status.js';
import PageShell from './PageShell.vue';
import Panel from './Panel.vue';
import FilterBar from './FilterBar.vue';
import EmptyState from './EmptyState.vue';
import StatusTag from './StatusTag.vue';

const props = defineProps({
  scope: { type: String, required: true },
  projectId: { type: String, default: '' },
});

const route = useRoute();
const isPlatform = computed(() => props.scope === 'platform');
const title = computed(() => (isPlatform.value ? '平台侧自动化任务' : '项目侧自动化任务'));

const loading = ref(false);
const rows = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);
const filters = reactive({ q: '', mode: '' });

const WEEKDAYS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 7, label: '周日' },
];
const WEEKDAY_CODE = { 1: 'MO', 2: 'TU', 3: 'WE', 4: 'TH', 5: 'FR', 6: 'SA', 7: 'SU' };
const PRESETS = [
  { value: 'daily', label: '每天' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'custom', label: '自定义规则' },
];

const dialogVisible = ref(false);
const saving = ref(false);
const editingId = ref('');
const form = reactive({
  title: '',
  execution_mode: 'scheduled',
  preset: 'daily',
  hour: 9,
  minute: 0,
  weekday: 1,
  monthDay: 1,
  customRule: '',
  prompt: '',
  enabled: true,
  timezone: 'Asia/Shanghai',
});
const preview = ref(null);
const previewing = ref(false);

const runsVisible = ref(false);
const runsTask = ref(null);
const runsLoading = ref(false);
const runs = ref([]);

function pad(value) {
  return String(value).padStart(2, '0');
}

function dtstartText(date) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`;
}

/** 表单 → 两行规则文本。起点取今天，保证第一次触发就在未来。 */
function buildRule() {
  if (form.preset === 'custom') return form.customRule.trim();
  const now = new Date();
  let start = new Date(now);
  const parts = [];
  if (form.preset === 'daily') {
    parts.push('FREQ=DAILY');
  } else if (form.preset === 'weekly') {
    const iso = now.getDay() === 0 ? 7 : now.getDay();
    start = new Date(now);
    start.setDate(now.getDate() + ((Number(form.weekday) - iso + 7) % 7));
    parts.push('FREQ=WEEKLY', `BYDAY=${WEEKDAY_CODE[form.weekday]}`);
  } else {
    const day = Number(form.monthDay);
    start = new Date(now.getFullYear(), now.getMonth(), Math.min(day, 28));
    parts.push('FREQ=MONTHLY', `BYMONTHDAY=${day}`);
  }
  parts.push(`BYHOUR=${Number(form.hour)}`, `BYMINUTE=${Number(form.minute)}`);
  return `DTSTART;TZID=${form.timezone}:${dtstartText(start)}\nRRULE:${parts.join(';')}`;
}

/** 已有规则 → 表单。认不出的形态退回「自定义规则」，不猜。 */
function fillFormFromRule(ruleText) {
  form.customRule = ruleText || '';
  if (!ruleText) {
    form.preset = 'daily';
    return;
  }
  const tzid = ruleText.match(/TZID=([^:;\n]+)/)?.[1];
  if (tzid) form.timezone = tzid;
  const rule = ruleText.split(/\r?\n/).find((line) => /^RRULE:/i.test(line.trim())) ?? '';
  const freq = rule.match(/FREQ=([A-Z]+)/i)?.[1]?.toUpperCase();
  const hour = Number(rule.match(/BYHOUR=(\d+)/i)?.[1] ?? 9);
  const minute = Number(rule.match(/BYMINUTE=(\d+)/i)?.[1] ?? 0);
  form.hour = Number.isFinite(hour) ? hour : 9;
  form.minute = Number.isFinite(minute) ? minute : 0;

  if (freq === 'DAILY') {
    form.preset = 'daily';
    return;
  }
  if (freq === 'WEEKLY' && /BYDAY=([A-Z]{2})/i.test(rule)) {
    const code = rule.match(/BYDAY=([A-Z]{2})/i)[1].toUpperCase();
    const found = WEEKDAYS.find((one) => WEEKDAY_CODE[one.value] === code);
    form.weekday = found?.value ?? 1;
    form.preset = 'weekly';
    return;
  }
  if (freq === 'MONTHLY' && /BYMONTHDAY=(\d+)/i.test(rule)) {
    form.monthDay = Number(rule.match(/BYMONTHDAY=(\d+)/i)[1]);
    form.preset = 'monthly';
    return;
  }
  form.preset = 'custom';
}

function resetForm() {
  Object.assign(form, {
    title: '',
    execution_mode: 'scheduled',
    preset: 'daily',
    hour: 9,
    minute: 0,
    weekday: 1,
    monthDay: 1,
    customRule: '',
    prompt: '',
    enabled: true,
    timezone: 'Asia/Shanghai',
  });
  editingId.value = '';
  preview.value = null;
}

function openCreate() {
  resetForm();
  dialogVisible.value = true;
}

function openEdit(row) {
  resetForm();
  editingId.value = row.task_id;
  form.title = row.title;
  form.execution_mode = row.execution_mode;
  form.prompt = row.prompt;
  form.enabled = row.enabled;
  form.timezone = row.timezone || 'Asia/Shanghai';
  if (row.rrule) fillFormFromRule(row.rrule);
  dialogVisible.value = true;
}

async function load() {
  loading.value = true;
  try {
    const query = {
      scope: props.scope,
      page: page.value,
      page_size: pageSize.value,
    };
    if (!isPlatform.value) query.project_id = props.projectId;
    if (filters.q.trim()) query.q = filters.q.trim();
    if (filters.mode) query.execution_mode = filters.mode;
    const data = await api.listAutomationTasks(query);
    rows.value = data?.items ?? [];
    total.value = Number(data?.total ?? 0);
    if (!rows.value.length && page.value > 1) {
      page.value -= 1;
      return load();
    }
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载自动化任务失败'));
  } finally {
    loading.value = false;
  }
}

function onFilterChange() {
  page.value = 1;
  load();
}

function resetFilters() {
  Object.assign(filters, { q: '', mode: '' });
  onFilterChange();
}

async function previewRule() {
  if (form.execution_mode !== 'scheduled') return;
  previewing.value = true;
  try {
    preview.value = await api.previewAutomation({
      rrule: buildRule(),
      timezone: form.timezone,
      count: 3,
    });
  } catch (err) {
    preview.value = null;
    ElMessage.error(errorMessage(err, '规则无法解析'));
  } finally {
    previewing.value = false;
  }
}

async function save() {
  const payload = {
    scope: props.scope,
    title: form.title.trim(),
    prompt: form.prompt.trim(),
    execution_mode: form.execution_mode,
    enabled: form.enabled,
    timezone: form.timezone,
  };
  if (!isPlatform.value) payload.project_id = props.projectId;
  if (form.execution_mode === 'scheduled') payload.rrule = buildRule();
  if (!payload.title) {
    ElMessage.warning('请填写任务名称');
    return;
  }
  if (!payload.prompt) {
    ElMessage.warning('请填写任务内容');
    return;
  }

  saving.value = true;
  try {
    if (editingId.value) {
      await api.updateAutomationTask(editingId.value, payload);
      ElMessage.success('已保存');
    } else {
      await api.createAutomationTask(payload);
      ElMessage.success('已创建');
    }
    dialogVisible.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存失败'));
  } finally {
    saving.value = false;
  }
}

async function runNow(row) {
  try {
    await ElMessageBox.confirm(
      `立即运行「${row.title}」一次？这次运行不影响它的定时计划。`,
      '立即运行',
      { confirmButtonText: '运行', cancelButtonText: '取消', type: 'info' },
    );
  } catch {
    return;
  }
  try {
    await api.runAutomationTask(row.task_id);
    ElMessage.success('已开始运行');
    await load();
    await openRuns(row);
  } catch (err) {
    ElMessage.error(errorMessage(err, '触发失败'));
  }
}

async function toggle(row) {
  try {
    await api.updateAutomationTask(row.task_id, { enabled: !row.enabled });
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '操作失败'));
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(
      `删除「${row.title}」？运行记录会一起删除，且不可恢复。`,
      '删除任务',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    );
  } catch {
    return;
  }
  try {
    await api.deleteAutomationTask(row.task_id);
    ElMessage.success('已删除');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '删除失败'));
  }
}

async function openRuns(row) {
  runsTask.value = row;
  runsVisible.value = true;
  runsLoading.value = true;
  try {
    const data = await api.listAutomationRuns(row.task_id, { page: 1, page_size: 20 });
    runs.value = data?.items ?? [];
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载运行记录失败'));
  } finally {
    runsLoading.value = false;
  }
}

async function refreshRuns() {
  if (!runsTask.value) return;
  try {
    const data = await api.listAutomationRuns(runsTask.value.task_id, { page: 1, page_size: 20 });
    runs.value = data?.items ?? [];
  } catch {
    // 静默：定时刷新失败不打断页面
  }
}

let timer = null;
/** 有运行中的记录就 5 秒刷一次列表，让「运行中」能自己变成成功/失败。 */
function watchRunning() {
  const anyRunning = rows.value.some((one) => one.last_status === 'running');
  if (anyRunning && !timer) {
    timer = setInterval(() => {
      load();
      refreshRuns();
    }, 5000);
  } else if (!anyRunning && timer) {
    clearInterval(timer);
    timer = null;
  }
}

watch(rows, watchRunning, { deep: true });
watch(() => route.query.project_id, () => {
  page.value = 1;
  load();
});

onMounted(load);
onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
  timer = null;
});
</script>

<template>
  <PageShell :title="title" subtitle="到点自动跑，或随时手动跑一次">
    <template #actions>
      <el-button @click="load">刷新</el-button>
      <el-button type="primary" @click="openCreate">新建任务</el-button>
    </template>

    <FilterBar @search="onFilterChange" @reset="resetFilters">
      <el-input
        v-model="filters.q"
        placeholder="按名称或内容搜索"
        clearable
        style="width: 220px"
        @keyup.enter="onFilterChange"
        @clear="onFilterChange"
      />
      <el-select v-model="filters.mode" placeholder="执行方式" clearable style="width: 140px" @change="onFilterChange">
        <el-option label="定时运行" value="scheduled" />
        <el-option label="临时手动" value="manual" />
      </el-select>
      <template #actions>
        <el-button type="primary" @click="onFilterChange">查询</el-button>
        <el-button @click="resetFilters">重置</el-button>
      </template>
    </FilterBar>

    <Panel>
      <el-table v-loading="loading" :data="rows" size="small">
        <el-table-column label="任务" min-width="180" prop="title" show-overflow-tooltip />
        <el-table-column label="执行方式" width="100">
          <template #default="{ row }">
            <el-tag size="small" effect="light" :type="row.execution_mode === 'scheduled' ? 'primary' : 'info'">
              {{ row.execution_mode === 'scheduled' ? '定时运行' : '临时手动' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag size="small" effect="light" :type="row.enabled ? 'success' : 'info'">
              {{ row.enabled ? '已启用' : '已停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="下次执行" width="170">
          <template #default="{ row }">
            <span v-if="row.next_run_at">{{ formatTime(row.next_run_at) }}</span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="最近一次" width="170">
          <template #default="{ row }">
            <span v-if="row.last_run_at">
              {{ formatTime(row.last_run_at) }}
              <el-tag v-if="row.last_status" size="small" effect="plain" type="info">
                {{ row.last_status === 'running' ? '运行中' : row.last_status === 'succeeded' ? '成功' : row.last_status === 'failed' ? '失败' : '已取消' }}
              </el-tag>
            </span>
            <span v-else class="muted">还没跑过</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="290" fixed="right">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="runNow(row)">立即运行</el-button>
            <el-button size="small" text @click="openRuns(row)">运行记录</el-button>
            <el-button size="small" text @click="openEdit(row)">编辑</el-button>
            <el-button size="small" text @click="toggle(row)">
              {{ row.enabled ? '停用' : '启用' }}
            </el-button>
            <el-button size="small" text type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <EmptyState description="还没有自动化任务" />
        </template>
      </el-table>

      <el-pagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next"
        class="list-pager"
        @current-change="load"
        @size-change="onFilterChange"
      />
    </Panel>

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑自动化任务' : '新建自动化任务'" width="620px">
      <el-form label-width="88px">
        <el-form-item label="任务名称">
          <el-input v-model="form.title" placeholder="例如：每天汇总平台待办" maxlength="120" />
        </el-form-item>
        <el-form-item label="执行方式">
          <el-radio-group v-model="form.execution_mode">
            <el-radio value="scheduled">定时运行</el-radio>
            <el-radio value="manual">临时手动</el-radio>
          </el-radio-group>
        </el-form-item>

        <template v-if="form.execution_mode === 'scheduled'">
          <el-form-item label="执行时间">
            <div class="rule-editor">
              <el-select v-model="form.preset" style="width: 130px">
                <el-option v-for="one in PRESETS" :key="one.value" :label="one.label" :value="one.value" />
              </el-select>

              <template v-if="form.preset === 'weekly'">
                <el-select v-model="form.weekday" style="width: 100px">
                  <el-option v-for="one in WEEKDAYS" :key="one.value" :label="one.label" :value="one.value" />
                </el-select>
              </template>
              <template v-else-if="form.preset === 'monthly'">
                <el-input-number v-model="form.monthDay" :min="1" :max="31" style="width: 120px" />
                <span class="muted">日</span>
              </template>
              <template v-else-if="form.preset === 'daily'">
                <span class="muted">每天</span>
              </template>

              <template v-if="form.preset !== 'custom'">
                <el-input-number v-model="form.hour" :min="0" :max="23" style="width: 110px" />
                <span class="muted">时</span>
                <el-input-number v-model="form.minute" :min="0" :max="59" :step="5" :step-strictly="false" style="width: 110px" />
                <span class="muted">分</span>
              </template>
            </div>
          </el-form-item>

          <el-form-item v-if="form.preset === 'custom'" label="规则">
            <el-input
              v-model="form.customRule"
              type="textarea"
              :rows="3"
              placeholder="DTSTART;TZID=Asia/Shanghai:20260101T090000&#10;RRULE:FREQ=DAILY;BYHOUR=9;BYMINUTE=0"
            />
          </el-form-item>

          <el-form-item label="预览">
            <div class="preview">
              <el-button size="small" :loading="previewing" @click="previewRule">看接下来 3 次</el-button>
              <span v-if="preview" class="muted">{{ preview.summary }}</span>
            </div>
            <ul v-if="preview" class="preview-list">
              <li v-for="one in preview.next" :key="one">{{ formatTime(one) }}</li>
            </ul>
          </el-form-item>
        </template>

        <el-form-item label="任务内容">
          <el-input
            v-model="form.prompt"
            type="textarea"
            :rows="5"
            placeholder="要它做什么，写清楚：读什么、做什么、产出什么"
          />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.enabled" />
          <span class="muted">停用后不会到点自动跑，但仍然可以手动运行</span>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="runsVisible" width="760px">
      <template #header>
        <div class="runs-head">
          <span>运行记录 · {{ runsTask?.title }}</span>
          <el-button size="small" @click="refreshRuns">刷新</el-button>
        </div>
      </template>
      <el-table v-loading="runsLoading" :data="runs" size="small" max-height="420">
        <el-table-column label="触发方式" width="100">
          <template #default="{ row }">
            <StatusTag group="automationTrigger" :value="row.trigger_type" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="结果" width="90">
          <template #default="{ row }">
            <StatusTag group="automationRun" :value="row.status" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="开始" width="170">
          <template #default="{ row }">{{ formatTime(row.started_at) }}</template>
        </el-table-column>
        <el-table-column label="结束" width="170">
          <template #default="{ row }">{{ row.finished_at ? formatTime(row.finished_at) : '—' }}</template>
        </el-table-column>
        <el-table-column label="摘要 / 错误" min-width="200">
          <template #default="{ row }">
            <span v-if="row.error" class="error-text">{{ row.error }}</span>
            <span v-else-if="row.summary" class="muted">{{ row.summary }}</span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <template #empty>
          <EmptyState description="还没有运行过" height="96px" />
        </template>
      </el-table>
    </el-dialog>
  </PageShell>
</template>

<style scoped>
.rule-editor {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
}

.preview {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
}

.preview-list {
  margin: 0;
  padding-left: var(--sap-pad);
  color: var(--sap-text-2);
  font-size: var(--sap-font-sm);
  line-height: 1.8;
}

.muted {
  color: var(--sap-muted);
  font-size: var(--sap-font-sm);
}

.error-text {
  color: var(--sap-danger);
  font-size: var(--sap-font-sm);
}

.list-pager {
  justify-content: flex-end;
}

.runs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
