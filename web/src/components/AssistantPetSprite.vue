<script setup>
// 看板娘立绘：直接播 web/public/pets 下的透明 GIF，一套角色三态。
//   没事 → idle（坐着打瞌睡，鼻涕泡 + Zzz）
//   干活 → busy（抵下巴 ↔ 挠头 + 问号）
//   干完 → done（邪魅笑 + 星星环绕）
// 角色跟主题走：护眼（paper）用暖色小太阳娘，醒目（contrast）用蓝白鲸鱼娘。
// 图片放在 public 下，按 BASE_URL 拼绝对路径，不经过打包，改图不用重新构建。
import { computed } from 'vue';
import { currentTheme } from '../theme.js';

// 资源版本号：换 web/public/pets 里的图之后，把这个数字 +1，
// 浏览器就会重新取图（Center 给静态图发了 max-age=3600，不加版本号会看到旧图）。
const ASSET_VERSION = 1;

const props = defineProps({
  // sleep | idle | busy | happy
  mood: { type: String, default: 'idle' },
  size: { type: [Number, String], default: 120 },
});

// 只有三套动画：打瞌睡、干活、干完；sleep 和 idle 都当作「没事」
const MOOD_TO_STATE = {
  sleep: 'idle',
  idle: 'idle',
  busy: 'busy',
  happy: 'done',
};

const src = computed(() => {
  const state = MOOD_TO_STATE[props.mood] || 'idle';
  const who = currentTheme.value === 'contrast' ? '' : 'claude-';
  return `${import.meta.env.BASE_URL}pets/mascot-${who}${state}.gif?v=${ASSET_VERSION}`;
});

const sizePx = computed(() => `${props.size}px`);

// 换主题或换状态时 GIF 要重新加载，否则浏览器会留着上一张
const resetKey = computed(() => src.value);
</script>

<template>
  <img
    :key="resetKey"
    class="pet-sprite"
    :class="`pet-sprite--${mood}`"
    :src="src"
    :style="{ width: sizePx, height: sizePx }"
    alt="AI 助手"
    draggable="false"
  />
</template>

<style scoped>
.pet-sprite {
  display: block;
  object-fit: contain;
  pointer-events: none;
  user-select: none;
  animation: pet-sprite-in 0.28s ease;
}

@keyframes pet-sprite-in {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pet-sprite {
    animation: none;
  }
}
</style>
