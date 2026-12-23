<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../api.js';
import { formatTime, OPTIONS, REQUIREMENT_KIND_TEXT, REQUIREMENT_KIND_TAG, QUESTION_SCENE_TEXT } from '../status.js';
import StatusTag from '../components/StatusTag.vue';
import EmptyState from '../components/EmptyState.vue';
import IdText from '../components/IdText.vue';
import { go } from '../nav.js';

const route = useRoute();
const router = useRouter();
const projectId = route.query.project_id;

const requirements = ref([]);
const tasks = ref([]);
const questions = ref([]);
const loading = ref(false);
const activeTab = ref('needs_info');

const questionDialog = ref(false);
const questionSubmitting = ref(false);
const questionForm = reactive({ text: '', asked_by: '', raised_in: 'meeting', participants: '' });

const questionDetail = ref(null);
const questionDetailVisible = ref(false);
const commentForm = reactive({ author: '', text: '' });
const commentSubmitting = ref(false);

async function openQuestionDetail(row) {
  try {
    questionDetail.value = await api.getQuestion(row.question_id);
    commentForm.author = questionDetail.value.participants?.[0] || '';
    commentForm.text = '';
    questionDetailVisible.value = true;
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载讨论失败'));
  }
}

async function submitComment() {
  if (!commentForm.author.trim() || !commentForm.text.trim()) {
    ElMessage.warning('请填写发言人与意见');
    return;
  }
  commentSubmitting.value = true;
  try {
    await api.addQuestionComment(questionDetail.value.question_id, {
      author: commentForm.author.trim(),
      text: commentForm.text.trim(),
    });
    commentForm.text = '';
    questionDetail.value = await api.getQuestion(questionDetail.value.question_id);
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '追加意见失败'));
  } finally {
    commentSubmitting.value = false;
  }
}
const openQuestions = computed(() => questions.value.filter((row) => row.status === 'open'));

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
  pending_assess: { label: '去评估', focus: 'assessment' },
  pending_decision: { label: '去做决定', focus: 'decision' },
  accepted: { label: '安排处理', focus: 'tasks' },
  closed: { label: '查看记录', focus: '' },
};

/**
 * 状态与所在分组重复时不显示：待评估页里每行都是「已提交」，
 * 再挂一个标签只是噪音；已结束组有两种状态，才需要标出来。
 */
function showStatus(row, group) {
  return group.statuses.length > 1 || row.status !== group.statuses[0];
}

const taskCountByRequirement = computed(() => {
  const map = {};
  for (const task of tasks.value) {
    if (!task.requirement_id) continue;
    map[task.requirement_id] = (map[task.requirement_id] || 0) + 1;
  }
  return map;
});

const grouped = computed(() => GROUPS.map((group) => {
  const rows = requirements.value.filter((item) => {
    if (!group.statuses.includes(item.status)) return false;
    if (group.key === 'accepted') return (taskCountByRequirement.value[item.requirement_id] || 0) === 0;
    return true;
  });
  return { ...group, rows };
}));

const totalCount = computed(() => requirements.value.length);

async function load() {
  if (!projectId) return;
  loading.value = true;
  try {
    const [requirementRows, taskRows, questionRows] = await Promise.all([
      api.listRequirements({ project_id: projectId }),
      api.listTasks({ project_id: projectId }).catch(() => []),
      api.listQuestions({ project_id: projectId }).catch(() => []),
    ]);
    requirements.value = requirementRows;
    tasks.value = taskRows;
    questions.value = questionRows;
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载需求失败'));
  } finally {
    loading.value = false;
  }
}

function openQuestionDialog() {
  Object.assign(questionForm, { text: '', asked_by: '', raised_in: 'meeting', participants: '' });
  questionDialog.value = true;
}

async function submitQuestion() {
  if (!questionForm.text.trim()) {
    ElMessage.warning('请填写问题');
    return;
  }
  questionSubmitting.value = true;
  try {
    const participants = questionForm.participants
      .split(/[，,、\s]+/)
      .map((one) => one.trim())
      .filter(Boolean);
    await api.createQuestion({
      project_id: projectId,
      text: questionForm.text.trim(),
      asked_by: questionForm.asked_by || undefined,
      raised_in: questionForm.raised_in || undefined,
      participants: participants.length ? participants : undefined,
    });
    questionDialog.value = false;
    ElMessage.success('待决问题已登记');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '登记失败'));
  } finally {
    questionSubmitting.value = false;
  }
}

async function answerQuestionRow(row) {
  try {
    const { value } = await ElMessageBox.prompt('结论', `解决：${row.text}`, {
      inputPlaceholder: '一句话结论',
    });
    if (!value || !String(value).trim()) return;
    await api.answerQuestion(row.question_id, { answer: String(value).trim(), answered_by: '面板' });
    ElMessage.success('已记录结论');
    await load();
  } catch (err) {
    if (err === 'cancel' || err === 'close') return;
    ElMessage.error(errorMessage(err, '记录失败'));
  }
}

async function dropQuestionRow(row) {
  try {
    const { value } = await ElMessageBox.prompt('作废理由', `作废：${row.text}`, {
      inputPlaceholder: '为什么不再需要它',
    });
    if (!value || !String(value).trim()) return;
    await api.dropQuestion(row.question_id, { reason: String(value).trim(), by: '面板' });
    ElMessage.success('已作废');
    await load();
  } catch (err) {
    if (err === 'cancel' || err === 'close') return;
    ElMessage.error(errorMessage(err, '作废失败'));
  }
}

function openCreate() {  Object.assign(form, {
    raw_text: '',
    kind: 'issue',
    claimed_level: '',
    claimed_reason: '',
    source_ref: '',
    author: '',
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
 * 不做，直接关掉：需求不一定要改代码，判断出不做就当场结掉，别拖着。
 * 走 POST /requirements/:id/decision（conclusion=rejected），确认人后端按当前主体补。
 */
async function closeRequirement(row) {
  let reason = '';
  try {
    const { value } = await ElMessageBox.prompt(`不做：${row.raw_text}`, '关掉这条需求', {
      inputPlaceholder: '为什么不做（一句话）',
      inputValidator: (text) => (text && String(text).trim() ? true : '请填写理由'),
    });
    reason = String(value || '').trim();
  } catch {
    return;
  }
  try {
    await api.decideRequirement(row.requirement_id, { conclusion: 'rejected', reason });
    ElMessage.success('已关掉');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '关掉失败'));
  }
}

onMounted(load);
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">需求工作台</h2>
      </div>
      <el-button type="primary" @click="openCreate">
        <el-icon><Plus /></el-icon>
        提交需求
      </el-button>
    </div>

    <div class="toolbar">
      <el-select v-if="!projectId" v-model="projectId" placeholder="选择项目" style="width: 240px" />
      <el-button size="small" @click="load">
        <el-icon><Refresh /></el-icon>
        刷新
      </el-button>
      <span class="list-total">共 {{ totalCount }} 条需求</span>
    </div>

    <EmptyState v-if="!loading && totalCount === 0" description="该项目还没有需求">
      <el-button type="primary" plain @click="openCreate">提交第一条需求</el-button>
    </EmptyState>

    <el-tabs v-else v-model="activeTab">
      <el-tab-pane
        v-for="group in grouped"
        :key="group.key"
        :name="group.key"
        :label="`${group.label}（${group.rows.length}）`"
      >
        <EmptyState
          v-if="group.rows.length === 0"
          :description="`${group.label}：暂无需求`"
          :height="'96px'"
        />
        <!-- 列表行，不是卡片：一行需求一句话 + 一行灰字元信息，行距 60px 左右 -->
        <div v-else class="requirement-list">
          <div
            v-for="row in group.rows"
            :key="row.requirement_id"
            class="requirement-row clickable"
            @click="openDetail(row)"
          >
            <div class="requirement-row__main">
              <div class="requirement-row__text">{{ row.raw_text }}</div>
              <div class="requirement-row__meta">
                <!-- 不传 muted：它用 Element 的浅灰（3.7:1），这里跟随元信息行的次级文字色 -->
                <IdText :id="row.requirement_id" />
                <el-tag size="small" effect="plain" :type="REQUIREMENT_KIND_TAG[row.kind] || 'info'">
                  {{ REQUIREMENT_KIND_TEXT[row.kind] || row.kind }}
                </el-tag>
                <span v-if="row.claimed_level || row.final_level">
                  自报 {{ row.claimed_level || '—' }} · 最终 {{ row.final_level || '—' }}
                </span>
                <span
                  v-if="row.claimed_level && row.final_level && row.claimed_level !== row.final_level"
                  class="requirement-row__warn"
                >
                  等级被调整
                </span>
                <span>{{ row.author || '—' }} · {{ formatTime(row.created_at) }}</span>
                <span v-if="group.key === 'accepted'">· 尚未安排处理</span>
              </div>
            </div>
            <div class="requirement-row__side">
              <!-- 状态与所在分组重复时不重复显示 -->
              <StatusTag v-if="showStatus(row, group)" group="requirement" :value="row.status" />
              <el-button
                size="small"
                text
                type="primary"
                @click.stop="openDetail(row, NEXT_STEP[group.key].focus)"
              >
                {{ NEXT_STEP[group.key].label }}
              </el-button>
              <el-button
                v-if="group.key !== 'closed'"
                size="small"
                text
                @click.stop="closeRequirement(row)"
              >
                关掉
              </el-button>
            </div>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <div class="panel" style="margin-top: 16px">
      <div class="panel__head">
        <span class="panel__title">待决问题</span>
        <span class="panel__count">{{ openQuestions.length }}</span>
      </div>
      <div class="toolbar">
        <el-button size="small" type="primary" plain @click="openQuestionDialog">登记待决问题</el-button>
      </div>
      <EmptyState v-if="openQuestions.length === 0" description="无" :height="'80px'" />
      <el-table v-else :data="openQuestions" size="small">
        <el-table-column prop="text" label="问题" min-width="240" show-overflow-tooltip />
        <el-table-column label="场景" width="100">
          <template #default="{ row }">{{ QUESTION_SCENE_TEXT[row.raised_in] || '—' }}</template>
        </el-table-column>
        <el-table-column label="提出" width="110">
          <template #default="{ row }">{{ row.asked_by || '—' }}</template>
        </el-table-column>
        <el-table-column label="参与" width="160" show-overflow-tooltip>
          <template #default="{ row }">{{ (row.participants || []).join('、') || '—' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="240">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="openQuestionDetail(row)">讨论</el-button>
            <el-button size="small" text type="primary" @click="answerQuestionRow(row)">填写结论</el-button>
            <el-button size="small" text @click="dropQuestionRow(row)">作废</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="questionDialog" title="登记待决问题" width="520px">
      <el-form label-width="96px">
        <el-form-item label="问题">
          <el-input v-model="questionForm.text" type="textarea" :rows="3" placeholder="还不确定的事，先记下来" />
        </el-form-item>
        <el-form-item label="场景">
          <el-select v-model="questionForm.raised_in" style="width: 100%">
            <el-option
              v-for="value in OPTIONS.questionScenes"
              :key="value"
              :label="QUESTION_SCENE_TEXT[value] || value"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="提出人">
          <el-input v-model="questionForm.asked_by" />
        </el-form-item>
        <el-form-item label="参与人">
          <el-input v-model="questionForm.participants" placeholder="用逗号或空格分隔" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="questionDialog = false">取消</el-button>
        <el-button type="primary" :loading="questionSubmitting" @click="submitQuestion">登记</el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="questionDetailVisible" size="480px" :title="questionDetail?.text || '问题讨论'">
      <div v-if="questionDetail">
        <div class="requirement-meta">
          <el-tag size="small" effect="plain">{{ QUESTION_SCENE_TEXT[questionDetail.raised_in] || '其他' }}</el-tag>
          <el-tag size="small" effect="plain" type="info">{{ questionDetail.status }}</el-tag>
          <span class="muted">{{ questionDetail.asked_by || '—' }} · {{ formatTime(questionDetail.created_at) }}</span>
        </div>

        <div style="margin: 12px 0 6px">
          <span class="muted">参与：{{ (questionDetail.participants || []).join('、') || '—' }}</span>
        </div>

        <div v-if="questionDetail.answer" class="panel" style="padding: 10px; margin-bottom: 12px">
          <div class="muted">结论</div>
          <div>{{ questionDetail.answer }}</div>
        </div>

        <div class="panel__head" style="margin-top: 12px">
          <span class="panel__title">讨论</span>
          <span class="panel__count">{{ questionDetail.comment_count || 0 }}</span>
        </div>
        <EmptyState v-if="!(questionDetail.comments || []).length" description="无" :height="'80px'" />
        <div v-for="comment in questionDetail.comments" :key="comment.comment_id" class="queue-item">
          <div class="queue-item__title">{{ comment.text }}</div>
          <div class="queue-item__meta muted">{{ comment.author }} · {{ formatTime(comment.created_at) }}</div>
        </div>

        <div style="margin-top: 16px; display: flex; flex-direction: column; gap: 8px">
          <el-input v-model="commentForm.author" placeholder="发言人" />
          <el-input v-model="commentForm.text" type="textarea" :rows="2" placeholder="意见" />
          <el-button type="primary" :loading="commentSubmitting" @click="submitComment">追加意见</el-button>
        </div>
      </div>
    </el-drawer>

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
            <el-option v-for="value in OPTIONS.levels" :key="value" :label="value" :value="value" />
          </el-select>
        </el-form-item>
        <el-form-item label="自报理由">
          <el-input v-model="form.claimed_reason" placeholder="理由" />
        </el-form-item>
        <el-form-item label="来源">
          <el-input v-model="form.source_ref" placeholder="会议 / 文档 / 链接" />
        </el-form-item>
        <el-form-item label="提出人">
          <el-input v-model="form.author" />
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

.requirement-list {
  background: var(--sap-bg-card);
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius);
  overflow: hidden;
}

.requirement-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border-top: 1px solid var(--sap-border-soft);
}

.requirement-row:first-child {
  border-top: none;
}

.requirement-row:hover {
  background: var(--sap-bg-hover);
}

.requirement-row__main {
  flex: 1;
  min-width: 0;
}

.requirement-row__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  line-height: 20px;
  color: var(--sap-text);
}

.requirement-row__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  flex-wrap: wrap;
  font-size: 13px;
  /* 用次级文字色而不是更浅的 muted：12px 的灰在纸上只有 3.6:1，读不清 */
  color: var(--sap-text-secondary);
}

.requirement-row__warn {
  color: var(--sap-warning);
}

.requirement-row__side {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}
</style>
