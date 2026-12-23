<script setup>
// 共识域：跨项目共享的知识、约定、习惯。
// 上半：查询；下半：补充（上传文档或文字写入指定记忆层）。
// 后端接口未就绪，先落壳。
import { ref } from 'vue';
import PageShell from '../components/PageShell.vue';
import Panel from '../components/Panel.vue';

const keyword = ref('');
const docName = ref('');
const layer = ref('shared');
const content = ref('');

const LAYERS = [
  { value: 'shared', label: 'L7 跨项目共享' },
  { value: 'domain', label: 'L4 领域知识' },
  { value: 'experience', label: 'L6 项目经验' },
];
</script>

<template>
  <PageShell title="共识" subtitle="跨项目共享的知识、约定与习惯">
    <Panel title="查询">
      <div class="consensus__search">
        <input v-model="keyword" class="consensus__input" placeholder="关键词，如：命名约定 / 发布流程" />
        <el-button size="small" type="primary">查询</el-button>
      </div>
      <p class="consensus__hint">需要后端提供共享内容的检索接口，当前先保留入口。</p>
    </Panel>

    <Panel title="补充">
      <div class="consensus__form">
        <div class="consensus__row">
          <input v-model="docName" class="consensus__input" placeholder="文档名，如：前端命名约定" />
          <select v-model="layer" class="consensus__input">
            <option v-for="item in LAYERS" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </div>
        <textarea v-model="content" class="consensus__textarea" placeholder="直接粘贴文字，或点右侧上传文档" />
        <div class="consensus__actions">
          <el-button size="small">上传文档</el-button>
          <el-button size="small" type="primary">写入</el-button>
        </div>
      </div>
      <p class="consensus__hint">写入需要后端存储接口，当前先保留入口。</p>
    </Panel>
  </PageShell>
</template>

<style scoped>
.consensus__search {
  display: flex;
  gap: var(--sap-gap);
}

.consensus__form {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}

.consensus__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  gap: var(--sap-gap);
}

.consensus__input {
  height: 32px;
  padding: 0 var(--sap-gap);
  font-size: var(--sap-font-sm);
  color: var(--sap-text);
  background: var(--sap-bg);
  border: 1px solid var(--sap-border);
  border-radius: var(--sap-radius-sm);
  outline: none;
}

.consensus__input:focus {
  border-color: var(--sap-primary);
}

.consensus__textarea {
  min-height: 140px;
  padding: var(--sap-gap);
  font-family: inherit;
  font-size: var(--sap-font-sm);
  line-height: 1.5;
  color: var(--sap-text);
  background: var(--sap-bg);
  border: 1px solid var(--sap-border);
  border-radius: var(--sap-radius-sm);
  outline: none;
  resize: vertical;
}

.consensus__textarea:focus {
  border-color: var(--sap-primary);
}

.consensus__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--sap-gap);
}

.consensus__hint {
  margin: 0;
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}
</style>