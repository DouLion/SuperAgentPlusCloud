<script setup>
// 看板娘立绘：直接播 web/public/pets 下的透明 GIF，一套角色四态。
//   没事 → idle（坐着打瞌睡，鼻涕泡 + Zzz）
//   干活 → busy（抵下巴 ↔ 挠头 + 问号）
//   干完 → done（邪魅笑 + 星星环绕）
//   失败 → fail（垂头丧气 + 叉号 + 掉灰星 + 汗珠）
// 角色跟主题走：护眼（paper）用暖色小太阳娘，醒目（contrast）用蓝白鲸鱼娘。
// 图片放在 public 下，按 BASE_URL 拼绝对路径，不经过打包，改图不用重新构建。
import { computed } from 'vue';
import { currentTheme } from '../theme.js';

// 资源版本号：换 web/public/pets 里的图之后，把这个数字 +1，
// 浏览器就会重新取图（Center 给静态图发了 max-age=3600，不加版本号会看到旧图）。
const ASSET_VERSION = 3;

// 看板娘角色：主题是默认值，localStorage['sap.pet.character'] 可以覆盖。
// 换角色不用改代码——把下面的名字写进 localStorage 即可（名字对应
// web/public/pets/mascot-<角色>-<状态>.gif）。
const THEME_CHARACTER = {
  paper: 'claude',      // 护眼：暖色小太阳娘
  contrast: 'whale',    // 醒目：蓝白鲸鱼娘
};
const CHARACTER_KEY = 'sap.pet.character';

const CHARACTER_ALIASES = {
  deepseek: 'whale',
  'deep seek': 'whale',
  'open-ai': 'openai',
  zhipu: 'glm',
  'z.ai': 'glm',
  zai: 'glm',
};

function readCharacter() {
  let raw = '';
  try {
    raw = (localStorage.getItem(CHARACTER_KEY) || '').trim().toLowerCase();
  } catch {
    // 隐私模式下 localStorage 不可用，用主题默认值
  }
  if (!raw) return '';
  return CHARACTER_ALIASES[raw] || raw;
}

const props = defineProps({
  // sleep | idle | busy | happy | fail
  mood: { type: String, default: 'idle' },
  size: { type: [Number, String], default: 120 },
});

// 四套动画：打瞌睡、干活、干完、失败；sleep 和 idle 都当作「没事」
const MOOD_TO_STATE = {
  sleep: 'idle',
  idle: 'idle',
  busy: 'busy',
  happy: 'done',
  fail: 'fail',
};

const src = computed(() => {
  const state = MOOD_TO_STATE[props.mood] || 'idle';
  const who = readCharacter() || THEME_CHARACTER[currentTheme.value] || 'claude';
  return `${import.meta.env.BASE_URL}pets/mascot-${who}-${state}.gif?v=${ASSET_VERSION}`;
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
