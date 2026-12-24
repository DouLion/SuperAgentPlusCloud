<script setup>
// 原创 Q 版「小鲸 Maid」吉祥物：参考 dsh-pet 的大肥鱼形象语言重绘（未使用其素材）。
// 纯 SVG + CSS：无外部资源、可无损缩放、表情与动作由 mood 驱动。
import { computed } from 'vue';

const props = defineProps({
  // sleep | idle | busy | happy | thinking
  mood: { type: String, default: 'idle' },
  size: { type: [Number, String], default: 88 },
  flipped: { type: Boolean, default: false },
});

const uid = `mascot${Math.random().toString(36).slice(2, 7)}`;
const sizePx = computed(() => `${props.size}px`);
const classes = computed(() => [
  'mascot',
  `mascot--${props.mood}`,
  props.flipped ? 'is-flipped' : '',
].filter(Boolean).join(' '));
</script>

<template>
  <svg
    class="mascot"
    :class="classes"
    :style="{ width: sizePx, height: sizePx }"
    viewBox="0 0 160 170"
    role="img"
    aria-label="AI 助手"
  >
    <defs>
      <linearGradient :id="`${uid}-body`" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="#4d5ea8" />
        <stop offset="55%" stop-color="#5f77c4" />
        <stop offset="100%" stop-color="#9ecdf0" />
      </linearGradient>
      <linearGradient :id="`${uid}-iris`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#8fd8fb" />
        <stop offset="55%" stop-color="#3f93e0" />
        <stop offset="100%" stop-color="#1f4a86" />
      </linearGradient>
      <linearGradient :id="`${uid}-fin`" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#b6e0f9" />
        <stop offset="100%" stop-color="#6aa9e8" />
      </linearGradient>
      <radialGradient :id="`${uid}-cheek`" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0%" stop-color="#ff9fb0" stop-opacity="0.8" />
        <stop offset="100%" stop-color="#ff9fb0" stop-opacity="0" />
      </radialGradient>
    </defs>

    <g class="mascot__root">
      <ellipse class="mascot__shadow" cx="80" cy="158" rx="46" ry="7" fill="#2e2a24" opacity="0.12" />

      <!-- 喷出的水花 -->
      <g class="mascot__spout" fill="none" stroke="#9ecdf0" stroke-linecap="round">
        <path d="M80 44c0-8-3-12-3-12" stroke-width="3" />
        <path d="M80 44c0-8 3-12 3-12" stroke-width="3" />
        <path d="M80 40c0-6-6-9-6-9" stroke-width="2.4" />
        <path d="M80 40c0-6 6-9 6-9" stroke-width="2.4" />
      </g>
      <g class="mascot__drops" fill="#9ecdf0">
        <circle cx="70" cy="24" r="3" />
        <circle cx="90" cy="24" r="3" />
        <circle cx="80" cy="16" r="2.4" />
      </g>

      <!-- 尾巴（两片鳍，根部插进身体里，避免看起来是浮空的） -->
      <g class="mascot__tail" transform="translate(-7 1)">
        <path
          :fill="`url(#${uid}-fin)`"
          d="M113 112c10-12 22-16 27-10 4 5-2 12-12 16-5 2-10 0-15-6Z"
        />
        <path
          :fill="`url(#${uid}-fin)`"
          d="M115 118c12 2 20 8 19 14-1 5-8 5-13 0-4-4-6-9-6-14Z"
        />
      </g>

      <!-- 身体（头身一体） -->
      <path
        class="mascot__body"
        :fill="`url(#${uid}-body)`"
        d="M80 44c-28 0-46 18-46 42 0 22 12 40 30 46 5 2 10 3 16 3s11-1 16-3c18-6 30-24 30-46 0-24-18-42-46-42Z"
      />
      <!-- 白肚皮 -->
      <path
        d="M80 96c-16 0-26 8-26 20 0 12 10 21 26 21s26-9 26-21c0-12-10-20-26-20Z"
        fill="#fdfbf6"
        opacity="0.92"
      />
      <!-- 胸前的蝴蝶结 -->
      <g class="mascot__bow" fill="#39457f">
        <path d="M80 104c-6-6-14-5-14 2 0 6 8 8 14 3Z" />
        <path d="M80 104c6-6 14-5 14 2 0 6-8 8-14 3Z" />
        <circle cx="80" cy="107" r="3.2" fill="#f2c46a" />
      </g>

      <!-- 胸鳍 -->
      <path class="mascot__flipper mascot__flipper--l" :fill="`url(#${uid}-fin)`" d="M42 96c-9 3-13 12-11 21 1 6 5 8 8 4 4-6 6-14 7-21 0-3-1-5-4-4Z" />
      <path class="mascot__flipper mascot__flipper--r" :fill="`url(#${uid}-fin)`" d="M118 96c9 3 13 12 11 21-1 6-5 8-8 4-4-6-6-14-7-21 0-3 1-5 4-4Z" />

      <!-- 女仆发箍 -->
      <path
        class="mascot__frill"
        d="M38 62c4-22 20-33 42-33s38 11 42 33c-5 3-10 1-12-4-6-13-17-19-30-19s-24 6-30 19c-2 5-7 7-12 4Z"
        fill="#fdfbf6"
      />
      <g class="mascot__frill-dots" fill="#eef3fb">
        <circle cx="47" cy="55" r="4.4" />
        <circle cx="59" cy="43" r="4.8" />
        <circle cx="80" cy="38" r="5" />
        <circle cx="101" cy="43" r="4.8" />
        <circle cx="113" cy="55" r="4.4" />
      </g>
      <!-- 发箍上的小蝴蝶结 -->
      <g class="mascot__hairbow" fill="#4d5ea8">
        <path d="M108 40c-5-4-11-2-11 3 0 5 6 6 11 3Z" />
        <path d="M108 40c5-4 11-2 11 3 0 5-6 6-11 3Z" />
        <circle cx="108" cy="43" r="2.4" fill="#f2c46a" />
      </g>

      <!-- 呆毛 -->
      <path
        class="mascot__ahoge"
        d="M79 42c-6-6-3-16 5-16 5 0 8 4 7 8"
        fill="none"
        stroke="#4d5ea8"
        stroke-width="3.6"
        stroke-linecap="round"
      />

      <!-- 腮红 -->
      <ellipse cx="54" cy="92" rx="10" ry="6.5" :fill="`url(#${uid}-cheek)`" />
      <ellipse cx="106" cy="92" rx="10" ry="6.5" :fill="`url(#${uid}-cheek)`" />

      <!-- 眼睛 -->
      <g class="mascot__eyes">
      <g class="mascot__eye">
          <ellipse cx="63" cy="80" rx="9" ry="11" fill="#fff" />
          <ellipse cx="63" cy="81" rx="7.2" ry="9.2" :fill="`url(#${uid}-iris)`" />
          <ellipse cx="63" cy="84" rx="3.3" ry="4.2" fill="#16224a" />
          <circle cx="60.5" cy="76" r="2.7" fill="#fff" />
          <circle cx="66" cy="86" r="1.4" fill="#fff" opacity="0.85" />
        </g>
        <g class="mascot__eye">
          <ellipse cx="97" cy="80" rx="9" ry="11" fill="#fff" />
          <ellipse cx="97" cy="81" rx="7.2" ry="9.2" :fill="`url(#${uid}-iris)`" />
          <ellipse cx="97" cy="84" rx="3.3" ry="4.2" fill="#16224a" />
          <circle cx="94.5" cy="76" r="2.7" fill="#fff" />
          <circle cx="100" cy="86" r="1.4" fill="#fff" opacity="0.85" />
        </g>
      </g>
      <!-- 嘴 -->
      <path class="mascot__mouth" d="M75 98c2.5 2.5 7.5 2.5 10 0" stroke="#c96b6b" stroke-width="2" stroke-linecap="round" fill="none" />
      <path class="mascot__mouth mascot__mouth--happy" d="M72 96c4.5 7 11.5 7 16 0" stroke="#c96b6b" stroke-width="2" stroke-linecap="round" fill="none" />

      <!-- 状态特效 -->
      <g class="mascot__fx mascot__fx--sleep" fill="#9ecdf0">
        <text x="120" y="52" font-size="15" font-weight="700">z</text>
        <text x="133" y="36" font-size="11" font-weight="700">z</text>
        <text x="142" y="24" font-size="8" font-weight="700">z</text>
      </g>
      <g class="mascot__fx mascot__fx--busy">
        <circle cx="130" cy="36" r="4" fill="#f2c46a" />
        <circle cx="139" cy="27" r="2.6" fill="#9ecdf0" />
        <circle cx="121" cy="26" r="2" fill="#b6e0f9" />
      </g>
      <g class="mascot__fx mascot__fx--happy" fill="#f2c46a">
        <path d="M128 30l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z" opacity="0.9" />
        <path d="M140 48l2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z" opacity="0.7" />
      </g>
      <g class="mascot__fx mascot__fx--thinking" fill="#b6e0f9">
        <circle cx="128" cy="36" r="5" opacity="0.85" />
        <circle cx="138" cy="28" r="3.4" opacity="0.65" />
        <circle cx="145" cy="21" r="2.2" opacity="0.45" />
      </g>
    </g>
  </svg>
</template>

<style scoped>
.mascot {
  display: block;
  overflow: visible;
  animation: mascot-breathe 3.6s ease-in-out infinite;
}

.mascot.is-flipped {
  /* 用独立 scale 属性：transform 已被呼吸动画占用 */
  scale: -1 1;
}

.mascot__shadow {
  animation: mascot-shadow 3.6s ease-in-out infinite;
}

.mascot__ahoge {
  transform-origin: 84px 38px;
  animation: mascot-ahoge 2.8s ease-in-out infinite;
}

.mascot__tail {
  transform-origin: 124px 122px;
  animation: mascot-tail 3.2s ease-in-out infinite;
}

.mascot__spout {
  transform-origin: 80px 44px;
  animation: mascot-spout 3.6s ease-in-out infinite;
}

.mascot__drops {
  animation: mascot-float 3.6s ease-in-out infinite;
}

.mascot__eye {
  transform-origin: center;
  animation: mascot-blink 5.4s infinite;
}

.mascot__eye:nth-child(2) {
  animation-delay: 0.05s;
}

.mascot__fx {
  opacity: 0;
}

.mascot__mouth--happy {
  opacity: 0;
}

/* ── 状态 ─────────────────────────────────────────────────────── */
.mascot--sleep .mascot__eye {
  animation: none;
  transform: scaleY(0.12);
}

.mascot--sleep .mascot__fx--sleep {
  opacity: 1;
  animation: mascot-float 3s ease-in-out infinite;
}

.mascot--sleep {
  animation: mascot-sleep 4.6s ease-in-out infinite;
}

.mascot--sleep .mascot__spout,
.mascot--sleep .mascot__drops {
  animation: none;
  opacity: 0.25;
}

.mascot--busy .mascot__fx--busy {
  opacity: 1;
  animation: mascot-float 1.6s ease-in-out infinite;
}

.mascot--busy .mascot__flipper--l {
  animation: mascot-flap 0.5s ease-in-out infinite alternate;
}

.mascot--busy .mascot__flipper--r {
  animation: mascot-flap 0.5s ease-in-out infinite alternate-reverse;
}

.mascot--thinking .mascot__fx--thinking {
  opacity: 1;
  animation: mascot-float 2.4s ease-in-out infinite;
}

.mascot--thinking .mascot__root {
  animation: mascot-tilt 3.6s ease-in-out infinite;
  transform-origin: 80px 150px;
}

.mascot--happy .mascot__fx--happy {
  opacity: 1;
  animation: mascot-pop 1.4s ease-in-out infinite;
}

.mascot--happy .mascot__mouth:not(.mascot__mouth--happy) {
  opacity: 0;
}

.mascot--happy .mascot__mouth--happy {
  opacity: 1;
}

.mascot--happy {
  animation: mascot-hop 0.9s ease-in-out infinite;
}

@keyframes mascot-breathe {
  0%,
  100% {
    transform: translateY(0) scale(1);
  }
  50% {
    transform: translateY(-3px) scale(1.015);
  }
}

@keyframes mascot-shadow {
  0%,
  100% {
    opacity: 0.12;
    transform: scale(1);
  }
  50% {
    opacity: 0.08;
    transform: scale(0.94);
  }
}

@keyframes mascot-ahoge {
  0%,
  100% {
    transform: rotate(-5deg);
  }
  50% {
    transform: rotate(7deg);
  }
}

@keyframes mascot-tail {
  0%,
  100% {
    transform: rotate(-6deg);
  }
  50% {
    transform: rotate(9deg);
  }
}

@keyframes mascot-spout {
  0%,
  100% {
    transform: scaleY(1);
    opacity: 0.9;
  }
  50% {
    transform: scaleY(0.82);
    opacity: 0.55;
  }
}

@keyframes mascot-blink {
  0%,
  92%,
  100% {
    transform: scaleY(1);
  }
  95% {
    transform: scaleY(0.08);
  }
}

@keyframes mascot-float {
  0%,
  100% {
    transform: translateY(0);
    opacity: 0.55;
  }
  50% {
    transform: translateY(-5px);
    opacity: 1;
  }
}

@keyframes mascot-flap {
  from {
    transform: rotate(22deg) translateY(0);
  }
  to {
    transform: rotate(14deg) translateY(-3px);
  }
}

@keyframes mascot-tilt {
  0%,
  100% {
    transform: rotate(-3deg);
  }
  50% {
    transform: rotate(3deg);
  }
}

@keyframes mascot-pop {
  0%,
  100% {
    transform: scale(0.85);
    opacity: 0.55;
  }
  50% {
    transform: scale(1.15);
    opacity: 1;
  }
}

@keyframes mascot-hop {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-8px);
  }
}

@keyframes mascot-sleep {
  0%,
  100% {
    transform: translateY(0) rotate(-4deg);
  }
  50% {
    transform: translateY(3px) rotate(-4deg) scale(0.985);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mascot,
  .mascot * {
    animation: none !important;
  }
}
</style>
