<script setup>
// P15 立项 / 发布 / 运维：不强制闭环，缺上游产物也能继续。
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import EmptyState from '../../../components/EmptyState.vue';

const route = useRoute();
const router = useRouter();
const projectId = route.query.project_id;

const loading = ref(false);
const saving = ref(false);
const error = ref('');

const initiation = ref(null);
const releases = ref([]);
const ops = ref(null);

const form = reactive({
  background: '',
  goals: '',
  non_goals: '',
  stakeholders: '',
  constraints: '',
  success_criteria: '',
  domain_notes: '',
  status: 'draft',
});

const releaseForm = reactive({
  version: '',
  title: '',
  release_notes: '',
  environments: '',
});

const incidentForm = reactive({
  title: '',
  severity: 'minor',
  impact: '',
});

const incidentStatus = ref('');
const openIncident = ref(null);

const SEVERITY_TEXT = {
  critical: '严重',
  major: '主要',
  minor: '次要',
  trivial: '轻微',
};
const SEVERITY_TYPE = {
  critical: 'danger',
  major: 'danger',
  minor: 'warning',
  trivial: 'info',
};
const INCIDENT_STATUS_TEXT = {
  open: '未处理',
  investigating: '处理中',
  mitigated: '已缓解',
  resolved: '已解决',
  closed: '已关闭',
};

const goalsList = computed(() => splitLines(form.goals));
const canSave = computed(() => goalsList.value.length > 0 || form.background.trim() !== '');

function splitLines(value) {
  return String(value ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function fillForm(data) {
  form.background = data?.background ?? '';
  form.goals = (data?.goals ?? []).join('\n');
  form.non_goals = (data?.non_goals ?? []).join('\n');
  form.stakeholders = (data?.stakeholders ?? []).join('\n');
  form.constraints = (data?.constraints ?? []).join('\n');
  form.success_criteria = (data?.success_criteria ?? []).join('\n');
  form.domain_notes = data?.domain_notes ?? '';
  form.status = data?.status ?? 'draft';
  initiation.value = data;
}

async function load() {
  if (!projectId) return;
  loading.value = true;
  error.value = '';
  try {
    const [init, rel, opsData] = await Promise.all([
      api.getInitiation(projectId).catch(() => null),
      api.listReleases(projectId).catch(() => []),
      api.getOpsOverview(projectId).catch(() => null),
    ]);
    fillForm(init);
    releases.value = rel ?? [];
    ops.value = opsData;
  } catch (err) {
    error.value = errorMessage(err, '加载生命周期数据失败');
  } finally {
    loading.value = false;
  }
}

async function save() {
  if (!canSave.value || saving.value) return;
  saving.value = true;
  error.value = '';
  try {
    const saved = await api.saveInitiation(projectId, {
      background: form.background.trim() || null,
      goals: splitLines(form.goals),
      non_goals: splitLines(form.non_goals),
      stakeholders: splitLines(form.stakeholders),
      constraints: splitLines(form.constraints),
      success_criteria: splitLines(form.success_criteria),
      domain_notes: form.domain_notes.trim() || null,
      status: form.status,
    });
    fillForm(saved);
    ElMessage.success('立项记录已保存（不强制闭环）');
  } catch (err) {
    error.value = errorMessage(err, '保存立项失败');
  } finally {
    saving.value = false;
  }
}

async function submitRelease() {
  if (!releaseForm.version.trim()) {
    ElMessage.warning('请填写版本号');
    return;
  }
  try {
    await api.createRelease(projectId, {
      version: releaseForm.version.trim(),
      title: releaseForm.title.trim() || null,
      release_notes: releaseForm.release_notes.trim() || null,
      environments: splitLines(releaseForm.environments),
    });
    releaseForm.version = '';
    releaseForm.title = '';
    releaseForm.release_notes = '';
    releaseForm.environments = '';
    ElMessage.success('发布计划已创建');
    await load();
  } catch (err) {
    error.value = errorMessage(err, '创建发布失败');
  }
}

async function changeRelease(release, status) {
  try {
    await api.updateRelease(release.release_id, {
      status,
      reason: status === 'rolled_back' ? '回滚' : undefined,
    });
    ElMessage.success(`状态已改为 ${status}`);
    await load();
  } catch (err) {
    error.value = errorMessage(err, '更新发布状态失败');
  }
}

function startIncident() {
  openIncident.value = {};
  incidentForm.title = '';
  incidentForm.severity = 'minor';
  incidentForm.impact = '';
  incidentStatus.value = 'open';
}

async function submitIncident() {
  if (!incidentForm.title.trim()) {
    ElMessage.warning('请填写故障标题');
    return;
  }
  try {
    await api.createIncident({
      project_id: projectId,
      title: incidentForm.title.trim(),
      severity: incidentForm.severity,
      impact: incidentForm.impact.trim() || null,
    });
    openIncident.value = null;
    ElMessage.success('故障已登记');
    await load();
  } catch (err) {
    error.value = errorMessage(err, '登记故障失败');
  }
}

async function resolveIncident(incident) {
  try {
    await api.updateIncident(incident.incident_id, {
      status: 'resolved',
      note: '处理完成',
    });
    ElMessage.success('故障已解决');
    await load();
  } catch (err) {
    error.value = errorMessage(err, '更新故障失败');
  }
}

onMounted(load);
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">立项与发布</h2>
        <div class="page-subtitle">立项、发布、故障都在这里；不强制闭环，缺上游不阻塞开发</div>
      </div>
      <el-button size="small" @click="load">
        <el-icon><Refresh /></el-icon>
        刷新
      </el-button>
    </div>

    <el-alert
      v-if="error"
      type="error"
      show-icon
      :closable="false"
      :title="error"
      class="error-alert"
    />

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">立项</span>
        <el-tag size="small" effect="plain">{{ form.status }}</el-tag>
      </div>
      <el-form label-width="90px" size="small">
        <el-form-item label="背景">
          <el-input v-model="form.background" type="textarea" :rows="2" placeholder="为什么做这个项目" />
        </el-form-item>
        <el-form-item label="目标">
          <el-input v-model="form.goals" type="textarea" :rows="3" placeholder="每行一个目标" />
        </el-form-item>
        <el-form-item label="不做">
          <el-input v-model="form.non_goals" type="textarea" :rows="2" placeholder="每行一个不做项" />
        </el-form-item>
        <el-form-item label="干系人">
          <el-input v-model="form.stakeholders" type="textarea" :rows="2" placeholder="每行一个" />
        </el-form-item>
        <el-form-item label="约束">
          <el-input v-model="form.constraints" type="textarea" :rows="2" placeholder="每行一个" />
        </el-form-item>
        <el-form-item label="成功标准">
          <el-input v-model="form.success_criteria" type="textarea" :rows="2" placeholder="每行一个" />
        </el-form-item>
        <el-form-item label="行业背景">
          <el-input v-model="form.domain_notes" type="textarea" :rows="2" placeholder="行业知识、业务规则、术语" />
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.status" size="small">
            <el-radio-button value="draft">草稿</el-radio-button>
            <el-radio-button value="confirmed">已确认</el-radio-button>
            <el-radio-button value="dropped">已放弃</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="saving" :disabled="!canSave" @click="save">保存立项</el-button>
          <span class="muted">留空也能保存；不填不影响后续需求与开发。</span>
        </el-form-item>
      </el-form>
    </div>

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">发布</span>
        <span class="muted">计划 → 发布 → 可回滚</span>
      </div>
      <div class="release-form">
        <el-input v-model="releaseForm.version" placeholder="版本号，如 1.2.0" style="width: 160px" />
        <el-input v-model="releaseForm.title" placeholder="标题" style="width: 180px" />
        <el-input v-model="releaseForm.environments" placeholder="环境，每行一个" style="width: 160px" />
        <el-button type="primary" size="small" @click="submitRelease">创建发布计划</el-button>
      </div>
      <el-table v-if="releases.length" :data="releases" size="small" border>
        <el-table-column label="版本" width="100" prop="version" />
        <el-table-column label="标题" min-width="180" prop="title" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'released' ? 'success' : row.status === 'rolled_back' ? 'danger' : 'info'" effect="plain">
              {{ row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="发布时间" width="160">
          <template #default="{ row }">{{ row.released_at ? formatTime(row.released_at) : '—' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="220">
          <template #default="{ row }">
            <el-button v-if="row.status === 'planned'" size="small" text type="primary" @click="changeRelease(row, 'released')">发布</el-button>
            <el-button v-if="row.status === 'released'" size="small" text type="warning" @click="changeRelease(row, 'rolled_back')">回滚</el-button>
          </template>
        </el-table-column>
      </el-table>
      <EmptyState v-else description="还没有发布计划" :height="'100px'" />
    </div>

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">故障</span>
        <div class="head-actions">
          <span v-if="ops" class="muted">未关闭 {{ ops.incidents.open }} / 共 {{ ops.incidents.total }}</span>
          <el-button size="small" type="primary" plain @click="startIncident">登记故障</el-button>
        </div>
      </div>

      <el-form v-if="openIncident" inline size="small" class="incident-form">
        <el-form-item label="标题">
          <el-input v-model="incidentForm.title" placeholder="故障标题" style="width: 240px" />
        </el-form-item>
        <el-form-item label="等级">
          <el-select v-model="incidentForm.severity" style="width: 110px">
            <el-option label="严重" value="critical" />
            <el-option label="主要" value="major" />
            <el-option label="次要" value="minor" />
            <el-option label="轻微" value="trivial" />
          </el-select>
        </el-form-item>
        <el-form-item label="影响">
          <el-input v-model="incidentForm.impact" placeholder="影响范围" style="width: 200px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" size="small" @click="submitIncident">登记</el-button>
          <el-button size="small" @click="openIncident = null">取消</el-button>
        </el-form-item>
      </el-form>

      <el-table v-if="ops && ops.incidents.items.length" :data="ops.incidents.items" size="small" border>
        <el-table-column label="标题" min-width="200" prop="title" />
        <el-table-column label="等级" width="90">
          <template #default="{ row }">
            <el-tag size="small" :type="SEVERITY_TYPE[row.severity] || 'info'" effect="plain">
              {{ SEVERITY_TEXT[row.severity] || row.severity }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">{{ INCIDENT_STATUS_TEXT[row.status] || row.status }}</template>
        </el-table-column>
        <el-table-column label="影响" min-width="180" prop="impact">
          <template #default="{ row }">{{ row.impact || '—' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120">
          <template #default="{ row }">
            <el-button
              v-if="!['resolved', 'closed'].includes(row.status)"
              size="small"
              text
              type="primary"
              @click="resolveIncident(row)"
            >
              标记解决
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <EmptyState v-else description="没有故障记录" :height="'100px'" />
    </div>
  </div>
</template>

<style scoped>
.error-alert {
  margin-bottom: 12px;
}

.release-form {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.incident-form {
  margin-bottom: 10px;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
</style>
