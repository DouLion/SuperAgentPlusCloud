<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../api.js';
import { hrefToPath } from '../nav.js';
import StatusTag from './StatusTag.vue';

const props = defineProps({
  projectId: { type: String, required: true },
});

const router = useRouter();
const query = ref('');
const loading = ref(false);
const error = ref('');
const answer = ref(null);

const RELATION = {
  done: { label: '已做过', tag: 'success' },
  in_progress: { label: '在做 / 部分做了', tag: 'warning' },
  related: { label: '相关，但没直接做', tag: 'info' },
};
const CONFIDENCE = { high: '高', medium: '中', low: '低' };

const sourceMap = computed(() => {
  const map = new Map();
  for (const source of answer.value?.sources || []) map.set(source.ref, source);
  return map;
});

function refLabel(ref) {
  const source = sourceMap.value.get(ref);
  return source ? `${source.type_label}：${source.title}` : ref;
}

function refTitle(ref) {
  const source = sourceMap.value.get(ref);
  return source ? `${source.layer_label} · ${source.title}` : ref;
}

function openRef(ref) {
  const source = sourceMap.value.get(ref);
  const target = hrefToPath(source?.href);
  if (target) router.push(target);
}

function openRequirement(href) {
  const target = hrefToPath(href);
  if (target) router.push(target);
}

async function run() {
  const text = query.value.trim();
  if (!text) {
    ElMessage.warning('先用一句话描述你想找回的事');
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    answer.value = await api.findMemoryByDescription({
      project_id: props.projectId,
      q: text,
    });
  } catch (err) {
    error.value = errorMessage(err, 'AI 找回失败');
    answer.value = null;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="panel find">
    <div class="panel__head">
      <span class="panel__title">AI 记忆找回</span>
      <span class="find__hint">
        忘了需求在哪？用一句话说说你记得的事，AI 会跨记忆层找出它，说明做没做过、谁提的、还缺什么
      </span>
    </div>

    <div class="find__toolbar">
      <el-input
        v-model="query"
        clearable
        placeholder="比如：之前好像提过页面上要加导出按钮，做了吗？"
        style="flex: 1; min-width: 240px"
        @keyup.enter="run"
        @clear="answer = null"
      />
      <el-button type="primary" plain :loading="loading" @click="run">AI 找回</el-button>
    </div>

    <el-alert
      v-if="error"
      type="warning"
      show-icon
      :closable="false"
      :title="error"
    />

    <template v-if="answer">
      <p v-if="answer.result" class="find__answer">{{ answer.result.answer }}</p>

      <div v-if="answer.result && answer.result.matches.length" class="find__matches">
        <div v-for="match in answer.result.matches" :key="match.requirement_id" class="find__match">
          <div class="find__match-head">
            <el-tag
              size="small"
              effect="plain"
              :type="(RELATION[match.relation] || RELATION.related).tag"
            >
              {{ (RELATION[match.relation] || RELATION.related).label }}
            </el-tag>
            <button type="button" class="find__title" @click="openRequirement(match.href)">
              {{ match.title }}
            </button>
            <StatusTag group="requirement" :value="match.status" size="small" />
            <span class="muted find__confidence">把握：{{ CONFIDENCE[match.confidence] || match.confidence }}</span>
          </div>
          <div class="find__reason">{{ match.reason }}</div>
          <div class="find__refs">
            <span class="muted">依据</span>
            <button
              v-for="ref in match.evidence_refs"
              :key="ref"
              type="button"
              class="find__ref"
              :title="refTitle(ref)"
              @click="openRef(ref)"
            >
              {{ refLabel(ref) }}
            </button>
          </div>
        </div>
      </div>

      <div
        v-if="answer.result && answer.result.uncertainties.length"
        class="find__uncertain"
      >
        <div class="find__subtitle">还不确定的</div>
        <ul>
          <li v-for="(one, index) in answer.result.uncertainties" :key="index">{{ one }}</li>
        </ul>
      </div>

      <div v-if="answer.message" class="find__message muted">{{ answer.message }}</div>

      <!-- 没有 AI 判断（未配置模型 / 模型没命中）时，把关键词候选列出来，仍然有用 -->
      <div
        v-if="(!answer.result || !answer.result.matches.length) && answer.candidates.length"
        class="find__candidates"
      >
        <div class="find__subtitle">
          {{ answer.result ? '关键词命中的候选需求' : '可能相关的需求' }}
        </div>
        <button
          v-for="candidate in answer.candidates"
          :key="candidate.requirement_id"
          type="button"
          class="find__candidate"
          @click="openRequirement(candidate.href)"
        >
          <span class="find__candidate-title">{{ candidate.title }}</span>
          <StatusTag group="requirement" :value="candidate.status" size="small" />
          <span class="muted">
            {{ candidate.author || '提出人未记录' }} · 任务完成 {{ candidate.task_done }}/{{ candidate.task_total }}
          </span>
        </button>
      </div>

      <div class="find__foot muted">
        AI 建议，仅供参考；不会改动任何需求状态。点标题或依据可打开原文核对。
        未接入的外部记忆层（会话 / MPAC / EntireContext）不参与判断。
      </div>
    </template>
  </div>
</template>

<style scoped>
.find {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}
.find__hint {
  color: var(--sap-text-3);
  font-size: var(--sap-font-xs);
}
.find__toolbar {
  display: flex;
  gap: var(--sap-gap);
  align-items: center;
  flex-wrap: wrap;
}
.find__answer {
  margin: 0;
  line-height: 1.7;
  white-space: pre-wrap;
}
.find__matches {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}
.find__match {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding: var(--sap-pad);
  background: var(--sap-bg-inset);
  border-radius: var(--sap-radius);
}
.find__match-head {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
}
.find__title {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--sap-link);
  font-size: var(--sap-font-md);
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}
.find__confidence {
  font-size: var(--sap-font-xs);
}
.find__reason {
  line-height: 1.7;
  font-size: var(--sap-font-sm);
}
.find__refs {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
  font-size: var(--sap-font-xs);
}
.find__ref {
  border: 1px solid var(--sap-border);
  background: var(--sap-bg-card);
  color: var(--sap-link);
  border-radius: var(--sap-radius-sm);
  padding: 0 var(--sap-gap);
  font-size: var(--sap-font-xs);
  line-height: 22px;
  cursor: pointer;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.find__ref:hover {
  background: var(--sap-bg-hover);
}
.find__subtitle {
  font-weight: 600;
  color: var(--sap-text);
  margin-bottom: var(--sap-gap);
}
.find__uncertain {
  font-size: var(--sap-font-sm);
  line-height: 1.7;
}
.find__uncertain ul {
  margin: 0;
  padding-left: var(--sap-pad);
}
.find__message {
  font-size: var(--sap-font-sm);
  line-height: 1.7;
}
.find__candidates {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}
.find__candidate {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
  text-align: left;
  border: 1px solid var(--sap-border);
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
  padding: var(--sap-pad);
  cursor: pointer;
}
.find__candidate:hover {
  background: var(--sap-bg-hover);
}
.find__candidate-title {
  color: var(--sap-link);
  font-weight: 600;
}
.find__foot {
  font-size: var(--sap-font-xs);
  line-height: 1.6;
}
</style>
