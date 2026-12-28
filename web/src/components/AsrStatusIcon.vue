<script setup>
// ASR 服务状态图标：只显示图标不显示文字，悬浮才说明是什么模型、出了什么错。
// 定时探活；录音页面等平台需要实时状态时用，不参与任何业务逻辑。
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { CircleCheckFilled, CircleCloseFilled, Loading } from '@element-plus/icons-vue';
import { api, errorMessage } from '../api.js';

const props = defineProps({
  /** 探活间隔（毫秒） */
  interval: { type: Number, default: 30000 },
});
const emit = defineEmits(['change']);

// checking | ok | starting | down
const state = ref('checking');
const model = ref('');
const detail = ref('');
let timer = null;

async function check() {
  try {
    const data = await api.asrHealth();
    if (data?.ok) {
      state.value = 'ok';
    } else if (data?.starting) {
      // vLLM 冷启动要 4 分多钟（模型加载 + torch.compile），这期间不能说「不可用」
      state.value = 'starting';
    } else {
      state.value = 'down';
    }
    model.value = data?.model || '';
    detail.value = data?.ok ? '' : (data?.error || '');
  } catch (error) {
    state.value = 'down';
    detail.value = errorMessage(error, '服务连不上');
  }
  emit('change', { state: state.value, model: model.value, detail: detail.value });
}

const tip = computed(() => {
  const name = model.value || 'Qwen3-ASR';
  if (state.value === 'ok') return `转写服务可用 · ${name}`;
  if (state.value === 'starting') return `转写服务启动中 · ${name}（首次或重建后要加载模型，约 4 分钟）`;
  if (state.value === 'down') {
    return `转写服务不可用 · ${name}${detail.value ? `（${detail.value}）` : ''}`;
  }
  return '正在检查转写服务';
});

const iconClass = computed(() => ({
  'asr-status__icon': true,
  'is-ok': state.value === 'ok',
  'is-starting': state.value === 'starting',
  'is-down': state.value === 'down',
  'is-checking': state.value === 'checking',
}));

onMounted(() => {
  check();
  if (props.interval > 0) timer = setInterval(check, props.interval);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
  timer = null;
});

defineExpose({ check, state, model });
</script>

<template>
  <el-tooltip :content="tip" placement="bottom" effect="dark">
    <span class="asr-status" role="img" :aria-label="tip">
      <el-icon v-if="state === 'checking' || state === 'starting'" :class="state === 'starting' ? 'is-starting is-loading' : 'is-checking is-loading'"><Loading /></el-icon>
      <el-icon v-else-if="state === 'ok'" class="is-ok"><CircleCheckFilled /></el-icon>
      <el-icon v-else class="is-down"><CircleCloseFilled /></el-icon>
    </span>
  </el-tooltip>
</template>

<style scoped>
.asr-status {
  display: inline-flex;
  align-items: center;
  cursor: default;
}

.asr-status__icon,
.asr-status :deep(.el-icon) {
  font-size: var(--sap-font-lg);
}

.is-ok {
  color: var(--sap-success);
}

.is-down {
  color: var(--sap-danger);
}

.is-checking {
  color: var(--sap-muted);
}

/* 启动中：同样的琥珀色转圈，和「不可用」的红叉明确区分 */
.is-starting {
  color: var(--sap-warning);
}

.is-loading {
  animation: asr-spin 1.4s linear infinite;
}

@keyframes asr-spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}
</style>
