<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, errorMessage } from '../api.js';
import { hrefToPath } from '../nav.js';

const props = defineProps({
  requirementId: { type: String, required: true },
});

const router = useRouter();
const loading = ref(false);
const error = ref('');
const brief = ref(null);

const COMPLETION = {
  done: { label: '已完成', tag: 'success' },
  in_progress: { label: '进行中', tag: 'warning' },
  not_started: { label: '尚未开始', tag: 'info' },
  unknown: { label: '无法判断', tag: 'info' },
};
const REQUESTOR = {
  found: { label: '有记录', tag: 'success' },
  not_recorded: { label: '未记录', tag: 'warning' },
  uncertain: { label: '待确认', tag: 'info' },
};
const POINT_KIND = {
  asked: '原始诉求',
  decided: '决定与评估',
  done: '已完成',
  remaining: '还没完成',
  people: '参与者',
};

const sourceMap = computed(() => {
  const map = new Map();
  for (const source of brief.value?.sources || []) map.set(source.ref, source);
  return map;
});

const layersText = computed(() => (brief.value?.context?.layers || [])
  .map((layer) => `${layer.label} ${layer.count}`)
  .join(' · '));

function refSource(ref) {
  return sourceMap.value.get(ref) || null;
}

function refLabel(ref) {
  const source = refSource(ref);
  if (!source) return ref;
  return `${source.type_label}：${source.title}`;
}

function refTitle(ref) {
  const source = refSource(ref);
  return source ? `${source.layer_label} · ${source.title}` : ref;
}

function openRef(ref) {
  const source = refSource(ref);
  const target = hrefToPath(source?.href);
  if (target) router.push(target);
}

async function generate() {
  loading.value = true;
  error.value = '';
  try {
    const result = await api.memoryBriefRequirement(props.requirementId);
    brief.value = result.brief;
  } catch (err) {
    error.value = errorMessage(err, '生成接手简报失败');
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <section class="panel brief">
    <div class="panel__head brief__head">
      <span class="panel__title">AI 接手简报</span>
      <span class="brief__hint">把记忆层里与这条需求有关的事实串起来 · 只读建议，未改变任何状态</span>
      <el-button
        size="small"
        type="primary"
        plain
        :loading="loading"
        class="brief__trigger"
        @click="generate"
      >
        {{ brief ? '重新生成' : '生成接手简报' }}
      </el-button>
    </div>

    <el-alert
      v-if="error"
      type="warning"
      show-icon
      :closable="false"
      :title="error"
    />

    <div v-if="!brief && !error" class="brief__empty muted">
      新接手？让 AI 根据需求原文、评估决定、任务、提交、评审与相关记忆，
      说明这条需求是谁提的、已经做了什么、还缺什么；每条结论都能点开出处核对。
    </div>

    <template v-else-if="brief">
      <div class="brief__lead">
        <el-tag
          size="small"
          effect="plain"
          :type="(COMPLETION[brief.completion] || COMPLETION.unknown).tag"
        >
          {{ (COMPLETION[brief.completion] || COMPLETION.unknown).label }}
        </el-tag>
        <strong class="brief__headline">{{ brief.headline }}</strong>
      </div>

      <p class="brief__answer">{{ brief.answer }}</p>

      <div class="brief__row">
        <span class="brief__label">提出人</span>
        <strong>{{ brief.requestor.name }}</strong>
        <el-tag
          size="small"
          effect="plain"
          :type="(REQUESTOR[brief.requestor.status] || REQUESTOR.uncertain).tag"
        >
          {{ (REQUESTOR[brief.requestor.status] || REQUESTOR.uncertain).label }}
        </el-tag>
        <button
          v-for="ref in brief.requestor.evidence_refs"
          :key="ref"
          type="button"
          class="brief__ref"
          :title="refTitle(ref)"
          @click="openRef(ref)"
        >
          {{ refLabel(ref) }}
        </button>
      </div>

      <ul class="brief__points">
        <li v-for="(point, index) in brief.points" :key="index" class="brief__point">
          <span class="brief__kind">{{ POINT_KIND[point.kind] || point.kind }}</span>
          <span class="brief__point-text">
            {{ point.text }}
            <span class="brief__refs">
              <button
                v-for="ref in point.refs"
                :key="ref"
                type="button"
                class="brief__ref"
                :title="refTitle(ref)"
                @click="openRef(ref)"
              >
                {{ refLabel(ref) }}
              </button>
            </span>
          </span>
        </li>
      </ul>

      <div v-if="brief.unknowns.length" class="brief__block">
        <div class="brief__block-title">还需要确认</div>
        <div v-for="(item, index) in brief.unknowns" :key="index" class="brief__unknown">
          <div><strong>{{ item.question }}</strong></div>
          <div class="muted">
            <span v-if="item.why">{{ item.why }}</span>
            <span v-if="item.check"> · 怎么确认：{{ item.check }}</span>
          </div>
        </div>
      </div>

      <div v-if="brief.next_steps.length" class="brief__block">
        <div class="brief__block-title">建议下一步</div>
        <ol class="brief__steps">
          <li v-for="(step, index) in brief.next_steps" :key="index">
            {{ step.action }}
            <button
              v-for="ref in step.refs"
              :key="ref"
              type="button"
              class="brief__ref"
              :title="refTitle(ref)"
              @click="openRef(ref)"
            >
              {{ refLabel(ref) }}
            </button>
          </li>
        </ol>
      </div>

      <div class="brief__foot muted">
        AI 建议，仅供参考；点开引用可核对原文。综合了 {{ brief.context.total }} 条记忆
        <span v-if="layersText">（{{ layersText }}）</span>。
        未接入的外部层（会话 / MPAC / EntireContext）不参与判断。
      </div>
    </template>
  </section>
</template>

<style scoped>
.brief {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}
.brief__head {
  gap: var(--sap-gap);
  flex-wrap: wrap;
}
.brief__hint {
  color: var(--sap-text-3);
  font-size: var(--sap-font-xs);
  flex: 1;
  min-width: 160px;
}
.brief__empty {
  font-size: var(--sap-font-sm);
  line-height: 1.7;
}
.brief__lead {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
}
.brief__headline {
  font-size: var(--sap-font-lg);
  color: var(--sap-text);
}
.brief__answer {
  margin: 0;
  line-height: 1.7;
  white-space: pre-wrap;
}
.brief__label {
  color: var(--sap-text-3);
  font-size: var(--sap-font-sm);
}
.brief__row {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
  padding: var(--sap-pad);
  background: var(--sap-bg-inset);
  border-radius: var(--sap-radius);
}
.brief__points {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}
.brief__point {
  display: flex;
  gap: var(--sap-gap);
  align-items: flex-start;
  line-height: 1.7;
}
.brief__kind {
  flex: none;
  min-width: 76px;
  padding: 0 var(--sap-gap);
  border-radius: var(--sap-radius-sm);
  background: var(--sap-primary-soft);
  color: var(--sap-primary);
  font-size: var(--sap-font-xs);
  line-height: 22px;
  text-align: center;
}
.brief__point-text {
  flex: 1;
  min-width: 0;
}
.brief__refs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--sap-gap);
}
.brief__ref {
  border: 1px solid var(--sap-border);
  background: var(--sap-bg-card);
  color: var(--sap-link);
  border-radius: var(--sap-radius-sm);
  padding: 0 var(--sap-gap);
  font-size: var(--sap-font-xs);
  line-height: 22px;
  cursor: pointer;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
}
.brief__ref:hover {
  background: var(--sap-bg-hover);
}
.brief__block {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding: var(--sap-pad);
  background: var(--sap-bg-inset);
  border-radius: var(--sap-radius);
}
.brief__block-title {
  font-weight: 600;
  color: var(--sap-text);
}
.brief__unknown {
  line-height: 1.7;
  font-size: var(--sap-font-sm);
}
.brief__steps {
  margin: 0;
  padding-left: var(--sap-pad);
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  line-height: 1.7;
}
.brief__foot {
  font-size: var(--sap-font-xs);
  line-height: 1.6;
}
</style>
