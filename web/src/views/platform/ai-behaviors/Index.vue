<script setup>
// AI 行为习惯：用对话迭代出「思考约束」，之后按阶段注入到工作区 AI 的上下文。
//
// 为什么要有这个页面：同一个模型，思考方式不对，给的东西看着完整但是硬的。
// 例：问「会议录制怎么探索」，它直接给「两个层面三个要点」，
// 缺的是「不清楚就说不清楚、先试再答、碰壁记下来」这类约束。
//
// 这个页面的对话区是**干净的**：不注入项目记忆、不带既有习惯，
// 只做一件事——把用户说的转成一条条约束。
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import EmptyState from '../../../components/EmptyState.vue';

const behaviors = ref([]);
const loading = ref(false);
const saving = ref(false);

// 编辑态
const editing = ref(null); // { behavior_id?, name, description, constraints, applies_to, is_default }
const isNew = ref(false);

// 对话态
const chatHistory = ref([]); // [{ role, content }]
const chatInput = ref('');
const chatBusy = ref(false);

const APPLIES_OPTIONS = [
  { value: 'all', label: '全部阶段' },
  { value: 'exploration', label: '探索新功能' },
  { value: 'requirement', label: '评估需求' },
  { value: 'design', label: '设计方案' },
  { value: 'development', label: '写代码' },
  { value: 'review', label: '评审' },
];

const APPLIES_TEXT = Object.fromEntries(APPLIES_OPTIONS.map((one) => [one.value, one.label]));

const currentConstraints = computed(() => (editing.value?.constraints || []).map((one) => ({
  text: one.text || '',
  note: one.note || '',
})));

async function load() {
  loading.value = true;
  try {
    const result = await api.listBehaviors();
    behaviors.value = result.items || [];
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载行为习惯失败'));
  } finally {
    loading.value = false;
  }
}

function startNew() {
  isNew.value = true;
  editing.value = {
    name: '',
    description: '',
    constraints: [],
    applies_to: 'all',
    is_default: false,
  };
  chatHistory.value = [];
  chatInput.value = '';
}

function startEdit(one) {
  isNew.value = false;
  editing.value = {
    behavior_id: one.behavior_id,
    name: one.name,
    description: one.description || '',
    constraints: (one.constraints || []).map((c) => ({ text: c.text, note: c.note || '' })),
    applies_to: one.applies_to,
    is_default: one.is_default,
  };
  chatHistory.value = [];
  chatInput.value = '';
}

function cancelEdit() {
  editing.value = null;
  isNew.value = false;
  chatHistory.value = [];
}

/** 手工加一条空约束 */
function addConstraint() {
  if (!editing.value) return;
  editing.value.constraints = [...(editing.value.constraints || []), { text: '', note: '' }];
}

function removeConstraint(index) {
  if (!editing.value) return;
  editing.value.constraints = (editing.value.constraints || []).filter((_, i) => i !== index);
}

/** 把当前约束同步到编辑态（对话返回后覆盖） */
function applyConstraints(list) {
  if (!editing.value) return;
  editing.value.constraints = (list || []).map((one) => ({
    text: one.text || '',
    note: one.note || '',
  }));
}

async function sendToDraft() {
  const question = chatInput.value.trim();
  if (!question) return;
  if (!editing.value) {
    ElMessage.warning('先点「新建」或「编辑」一条习惯');
    return;
  }

  chatHistory.value = [...chatHistory.value, { role: 'user', content: question }];
  chatInput.value = '';
  chatBusy.value = true;
  try {
    const result = await api.draftBehavior({ history: chatHistory.value, current: currentConstraints.value });
    chatHistory.value = [
      ...chatHistory.value,
      {
        role: 'assistant',
        content: (result.constraints || []).map((one, i) => `${i + 1}. ${one.text}${one.note ? `（${one.note}）` : ''}`).join('\n'),
      },
    ];
    applyConstraints(result.constraints);
  } catch (err) {
    chatHistory.value = [
      ...chatHistory.value,
      { role: 'assistant', content: '（生成失败：' + errorMessage(err, '不知道哪里出错') + '）' },
    ];
  } finally {
    chatBusy.value = false;
  }
}

async function save() {
  if (!editing.value) return;
  const name = String(editing.value.name || '').trim();
  if (!name) {
    ElMessage.warning('先给这条习惯起个名字');
    return;
  }
  const constraints = (editing.value.constraints || []).filter((one) => String(one.text || '').trim());
  if (constraints.length === 0) {
    ElMessage.warning('至少写一条思考约束');
    return;
  }

  saving.value = true;
  try {
    const payload = {
      name,
      description: editing.value.description || '',
      constraints,
      applies_to: editing.value.applies_to,
      is_default: Boolean(editing.value.is_default),
    };
    if (isNew.value) {
      await api.createBehavior(payload);
      ElMessage.success(`已保存「${name}」`);
    } else {
      await api.updateBehavior(editing.value.behavior_id, payload);
      ElMessage.success(`已更新「${name}」`);
    }
    await load();
    cancelEdit();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存失败'));
  } finally {
    saving.value = false;
  }
}

async function remove(one) {
  try {
    await api.deleteBehavior(one.behavior_id);
    ElMessage.success(`已删除「${one.name}」`);
    if (editing.value?.behavior_id === one.behavior_id) cancelEdit();
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '删除失败'));
  }
}

async function makeDefault(one) {
  try {
    await api.updateBehavior(one.behavior_id, { is_default: true });
    ElMessage.success(`「${one.name}」已设为默认`);
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '设置默认失败'));
  }
}

onMounted(load);
</script>

<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h2 class="page-title">AI 行为习惯</h2>
        <div class="page-subtitle">
          用对话把「希望 AI 怎么思考」写成一条条约束，之后按阶段注入到 AI 的上下文。
          它不改模型，只改思考方式。
        </div>
      </div>
      <el-button type="primary" @click="startNew">新建习惯</el-button>
    </div>

    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="对话区的 AI 是干净的：不带项目记忆、不带已有习惯。它只负责把你说的转成约束，不替你决定。"
      style="margin-bottom: 12px"
    />

    <div v-if="!editing" v-loading="loading">
      <EmptyState v-if="behaviors.length === 0" description="还没有行为习惯。点右上角「新建习惯」，跟它说说你想要什么样的思考方式。" :height="'240px'" />
      <div v-else class="behavior-list">
        <div v-for="one in behaviors" :key="one.behavior_id" class="behavior-card">
          <div class="behavior-card__head">
            <strong>{{ one.name }}</strong>
            <el-tag v-if="one.is_default" size="small" type="success" effect="plain">默认</el-tag>
            <el-tag size="small" effect="plain">{{ APPLIES_TEXT[one.applies_to] || one.applies_to }}</el-tag>
            <span class="muted">{{ (one.constraints || []).length }} 条约束</span>
          </div>
          <div v-if="one.description" class="behavior-card__desc">{{ one.description }}</div>
          <ul class="behavior-card__list">
            <li v-for="(c, i) in (one.constraints || []).slice(0, 4)" :key="i">
              {{ c.text }}<span v-if="c.note" class="muted">（{{ c.note }}）</span>
            </li>
            <li v-if="(one.constraints || []).length > 4" class="muted">还有 {{ one.constraints.length - 4 }} 条…</li>
          </ul>
          <div class="behavior-card__actions">
            <el-button size="small" @click="startEdit(one)">编辑</el-button>
            <el-button v-if="!one.is_default" size="small" text @click="makeDefault(one)">设为默认</el-button>
            <el-button size="small" text type="danger" @click="remove(one)">删除</el-button>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="editor">
      <div class="editor__left">
        <el-form label-position="top" size="small">
          <el-form-item label="名字" required>
            <el-input v-model="editing.name" placeholder="例：探索式 / 批判式 / 简洁式" />
          </el-form-item>
          <el-form-item label="一句话说明">
            <el-input v-model="editing.description" placeholder="什么时候用它" />
          </el-form-item>
          <el-form-item label="适用阶段">
            <el-select v-model="editing.applies_to" style="width: 100%">
              <el-option v-for="opt in APPLIES_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-checkbox v-model="editing.is_default">设为默认（该阶段没有更匹配的时用它）</el-checkbox>
          </el-form-item>
        </el-form>

        <div class="constraints">
          <div class="constraints__head">
            <span>思考约束（{{ (editing.constraints || []).length }} 条）</span>
            <el-button size="small" text @click="addConstraint">+ 手工加一条</el-button>
          </div>
          <div v-if="(editing.constraints || []).length === 0" class="muted" style="padding: 8px 0">
            还没有约束。在右边跟它说，或者点「手工加一条」。
          </div>
          <div v-for="(c, i) in (editing.constraints || [])" :key="i" class="constraint-row">
            <span class="constraint-row__no">{{ i + 1 }}</span>
            <el-input v-model="c.text" placeholder="约束内容" size="small" />
            <el-input v-model="c.note" placeholder="为什么（可空）" size="small" style="width: 160px" />
            <el-button size="small" text type="danger" @click="removeConstraint(i)">删</el-button>
          </div>
        </div>
      </div>

      <div class="editor__right">
        <div class="chat__head">跟它说你要什么样的思考方式</div>
        <div class="chat__body">
          <div v-if="chatHistory.length === 0" class="muted chat__hint">
            例：<br>
            · 「我要一个探索式的，不清楚就说不清楚」<br>
            · 「太硬了，软一点，别老是分点」<br>
            · 「加一条：先看代码再回答」
          </div>
          <div v-for="(m, i) in chatHistory" :key="i" :class="['chat__msg', m.role === 'user' ? 'chat__msg--user' : 'chat__msg--ai']">
            <div class="chat__role">{{ m.role === 'user' ? '你' : '它' }}</div>
            <div class="chat__text">{{ m.content }}</div>
          </div>
          <div v-if="chatBusy" class="muted" style="padding: 8px 0">…</div>
        </div>
        <div class="chat__input">
          <el-input
            v-model="chatInput"
            type="textarea"
            :rows="3"
            placeholder="说你的要求，它帮你写成约束"
            @keydown.enter.exact.prevent="sendToDraft"
          />
          <el-button type="primary" :loading="chatBusy" style="margin-top: 8px" @click="sendToDraft">
            说给它
          </el-button>
        </div>
      </div>
    </div>

    <div v-if="editing" class="editor__footer">
      <el-button @click="cancelEdit">取消</el-button>
      <el-button type="primary" :loading="saving" @click="save">保存</el-button>
    </div>
  </div>
</template>

<style scoped>
.behavior-list {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}

.behavior-card {
  background: var(--sap-bg-card);
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius);
  padding: var(--sap-pad);
}

.behavior-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.behavior-card__desc {
  color: var(--sap-text-2);
  font-size: var(--sap-font-sm);
  margin-bottom: 6px;
}

.behavior-card__list {
  margin: 0 0 8px;
  padding-left: 18px;
  color: var(--sap-text-2);
  font-size: var(--sap-font-sm);
  line-height: 1.7;
}

.behavior-card__actions {
  display: flex;
  gap: 4px;
}

.editor {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: var(--sap-gap);
}

.editor__left,
.editor__right {
  background: var(--sap-bg-card);
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius);
  padding: var(--sap-pad);
}

.constraints__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 8px 0;
  font-size: var(--sap-font-sm);
  color: var(--sap-text-2);
}

.constraint-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.constraint-row__no {
  width: 18px;
  text-align: right;
  color: var(--sap-muted);
  font-size: var(--sap-font-xs);
}

.chat__head {
  font-size: var(--sap-font-sm);
  color: var(--sap-text-2);
  margin-bottom: 8px;
}

.chat__body {
  min-height: 240px;
  max-height: 420px;
  overflow-y: auto;
  border-top: 1px solid var(--sap-border-soft);
  border-bottom: 1px solid var(--sap-border-soft);
  padding: 8px 0;
}

.chat__hint {
  font-size: var(--sap-font-sm);
  line-height: 1.8;
}

.chat__msg {
  margin-bottom: 10px;
}

.chat__role {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
  margin-bottom: 2px;
}

.chat__text {
  white-space: pre-wrap;
  font-size: var(--sap-font-sm);
  line-height: 1.6;
}

.chat__msg--user .chat__text {
  color: var(--sap-text);
}

.chat__msg--ai .chat__text {
  color: var(--sap-text-2);
}

.editor__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: var(--sap-gap);
}
</style>
