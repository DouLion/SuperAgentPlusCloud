<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../api.js';
import { shortId } from '../ids.js';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  projectId: { type: String, default: '' },
  actorId: { type: String, default: '' },
});

const emit = defineEmits(['update:modelValue', 'created']);

const submitting = ref(false);
const result = ref(null);
const trunkItems = ref([]);
const loadingTrunk = ref(false);

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const form = reactive({
  title: '',
  description: '',
  kind: 'bug',
  serves_item_ids: [],
  done_when: [''],
  scope: '',
  non_scope: '',
  is_simple: false,
  simple_change: '',
});

const KIND_OPTIONS = [
  { value: 'bug', label: '缺陷' },
  { value: 'optimization', label: '优化' },
  { value: 'feature', label: '新功能' },
  { value: 'other', label: '其他' },
];

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    result.value = null;
    loadTrunk();
  },
);

watch(
  () => props.projectId,
  () => {
    if (props.modelValue) loadTrunk();
  },
);

async function loadTrunk() {
  if (!props.projectId) {
    trunkItems.value = [];
    return;
  }
  loadingTrunk.value = true;
  try {
    const rows = await api.listTrunkItems({ project_id: props.projectId, status: 'active' });
    trunkItems.value = Array.isArray(rows) ? rows : [];
  } catch (err) {
    trunkItems.value = [];
    ElMessage.error(errorMessage(err, '加载主干条目失败'));
  } finally {
    loadingTrunk.value = false;
  }
}

function reset() {
  Object.assign(form, {
    title: '',
    description: '',
    kind: 'bug',
    serves_item_ids: [],
    done_when: [''],
    scope: '',
    non_scope: '',
    is_simple: false,
    simple_change: '',
  });
  result.value = null;
}

function addDoneWhen() {
  form.done_when.push('');
}

function removeDoneWhen(index) {
  if (form.done_when.length <= 1) return;
  form.done_when.splice(index, 1);
}

async function submit() {
  if (!props.projectId) {
    ElMessage.warning('请先选择项目');
    return;
  }
  if (!props.actorId) {
    ElMessage.warning('请先选择主体');
    return;
  }
  const doneWhen = form.done_when.map((item) => String(item).trim()).filter(Boolean);
  if (!form.title.trim()) {
    ElMessage.warning('请填写标题');
    return;
  }
  if (!doneWhen.length) {
    ElMessage.warning('请至少填写一条完成条件');
    return;
  }
  if (!form.serves_item_ids.length) {
    ElMessage.warning('请选择至少一个 active 主干条目');
    return;
  }
  submitting.value = true;
  try {
    const created = await api.quickChange({
      project_id: props.projectId,
      title: form.title.trim(),
      description: form.description.trim(),
      kind: form.kind,
      actor_id: props.actorId,
      serves_item_ids: form.serves_item_ids,
      done_when: doneWhen,
      scope: form.scope.trim(),
      non_scope: form.non_scope.trim(),
      is_simple: form.is_simple,
      simple_change: form.simple_change.trim(),
    });
    result.value = created;
    ElMessage.success(`已创建任务 ${shortId(created.task?.task_id)}`);
    emit('created', created);
  } catch (err) {
    ElMessage.error(errorMessage(err, '快速改动创建失败'));
  } finally {
    submitting.value = false;
  }
}

function close() {
  visible.value = false;
  reset();
}

function openTask() {
  const taskId = result.value?.task?.task_id;
  if (!taskId) return;
  close();
  // URL 结构：/project/<域>/<子域>?project_id=（任务详情在「执行」域下）
  window.location.href = `/sap-cloud/project/execution/task-detail/${taskId}?project_id=${props.projectId}`;
}
</script>

<template>
  <el-dialog v-model="visible" title="快速改动（低影响）" width="640px" @closed="reset">
    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="低影响快速通道：直接生成需求 + 评估 + 决定 + 任务，不替代正式评估。"
      style="margin-bottom: 12px"
    />

    <div v-if="result" class="result">
      <el-descriptions :column="1" border>
        <el-descriptions-item label="需求">{{ result.requirement?.requirement_id || '—' }}</el-descriptions-item>
        <el-descriptions-item label="任务">{{ result.task?.task_id || '—' }}</el-descriptions-item>
        <el-descriptions-item label="决定">{{ result.decision?.decision_id || '—' }}</el-descriptions-item>
      </el-descriptions>
      <div class="actions">
        <el-button type="primary" @click="openTask">查看任务</el-button>
        <el-button @click="reset">再建一个</el-button>
        <el-button @click="close">关闭</el-button>
      </div>
    </div>

    <el-form v-else :model="form" label-width="96px">
      <el-form-item label="标题" required>
        <el-input v-model="form.title" maxlength="120" show-word-limit placeholder="一句话说明要改什么" />
      </el-form-item>
      <el-form-item label="描述">
        <el-input v-model="form.description" type="textarea" :rows="2" placeholder="补充背景，可空" />
      </el-form-item>
      <el-form-item label="类型" required>
        <el-select v-model="form.kind" style="width: 180px">
          <el-option v-for="item in KIND_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="服务主干" required>
        <el-select
          v-model="form.serves_item_ids"
          multiple
          filterable
          :loading="loadingTrunk"
          placeholder="选择 active 主干条目（可空）"
          style="width: 100%"
        >
          <el-option
            v-for="item in trunkItems"
            :key="item.item_id"
            :label="item.statement"
            :value="item.item_id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="完成条件" required>
        <div style="width: 100%">
          <div v-for="(item, index) in form.done_when" :key="index" class="done-row">
            <el-input v-model="form.done_when[index]" placeholder="可检验的完成条件" />
            <el-button text type="danger" :disabled="form.done_when.length <= 1" @click="removeDoneWhen(index)">
              删除
            </el-button>
          </div>
          <el-button size="small" text type="primary" @click="addDoneWhen">+ 添加完成条件</el-button>
        </div>
      </el-form-item>
      <el-form-item label="范围">
        <el-input v-model="form.scope" placeholder="改哪些模块/文件，可空" />
      </el-form-item>
      <el-form-item label="非范围">
        <el-input v-model="form.non_scope" placeholder="明确不做什么，可空" />
      </el-form-item>
      <el-form-item label="简单任务">
        <el-switch v-model="form.is_simple" />
        <span class="muted" style="margin-left: 8px">开启后负责人可自行修改任务说明与完成条件</span>
      </el-form-item>
      <el-form-item v-if="form.is_simple" label="简单改动">
        <el-input v-model="form.simple_change" type="textarea" :rows="2" placeholder="例如：font-size 14px -> 16px；color #333 -> #111" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button v-if="!result" type="primary" :loading="submitting" @click="submit">创建并查看任务</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.done-row {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}

.result {
  padding: 4px 0;
}

.actions {
  display: flex;
  gap: 8px;
  margin-top: 16px;
}
</style>
