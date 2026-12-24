<script setup>
// 原创 Q 版「Claude 风」少女（宣纸主题用）：珊瑚橘长发 + 奶油白长裙 + 黑色蝴蝶结 + 向日葵发饰。
// 不是 Anthropic 官方形象，也不使用任何第三方素材；用 Claude 的珊瑚橘配色语言手绘 SVG，
// 与「浅宣纸」暖色调（--paper-base #f5f1ea / --accent-ochre #a07a5b）同色系。
import { computed } from 'vue';

const props = defineProps({
  // sleep | idle | busy | happy | thinking
  mood: { type: String, default: 'idle' },
  size: { type: [Number, String], default: 88 },
  flipped: { type: Boolean, default: false },
});

const uid = `claude${Math.random().toString(36).slice(2, 7)}`;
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
    viewBox="0 0 160 172"
    role="img"
    aria-label="AI 助手"
  >
    <defs>
      <linearGradient :id="`${uid}-hair`" x1="0.2" y1="0" x2="0.7" y2="1">
        <stop offset="0%" stop-color="#E08A5E" />
        <stop offset="45%" stop-color="#D97757" />
        <stop offset="100%" stop-color="#C05F3F" />
      </linearGradient>
      <linearGradient :id="`${uid}-dress`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FDF8F0" />
        <stop offset="100%" stop-color="#F3E6D4" />
      </linearGradient>
      <linearGradient :id="`${uid}-iris`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#D99A4E" />
        <stop offset="55%" stop-color="#B5651D" />
        <stop offset="100%" stop-color="#7A3E12" />
      </linearGradient>
      <linearGradient :id="`${uid}-book`" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#7A5236" />
        <stop offset="100%" stop-color="#5A3A24" />
      </linearGradient>
      <radialGradient :id="`${uid}-cheek`" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0%" stop-color="#E89070" stop-opacity="0.7" />
        <stop offset="100%" stop-color="#E89070" stop-opacity="0" />
      </radialGradient>
    </defs>

    <g class="mascot__root">
      <ellipse class="mascot__shadow" cx="80" cy="163" rx="44" ry="6" fill="#2e2a24" opacity="0.1" />

      <!-- 背后长发 -->
      <path
        class="mascot__hair-back"
        :fill="`url(#${uid}-hair)`"
        d="M80 26c-27 0-43 18-43 44 0 16 3 28 5 40 2 12 1 22-4 32-5 10 3 18 12 15 8-3 11-11 11-19 6 6 13 6 19 0 0 8 3 16 11 19 9 3 17-5 12-15-5-10-6-20-4-32 2-12 5-24 5-40 0-26-16-44-44-44Z"
      />

      <!-- 裙子 -->
      <path
        class="mascot__dress"
        :fill="`url(#${uid}-dress)`"
        d="M80 104c-16 0-27 6-30 15l-9 33c-1 5 2 8 7 8h64c5 0 8-3 7-8l-9-33c-3-9-14-15-30-15Z"
        stroke="#DCC5A8"
        stroke-width="1.4"
      />
      <!-- 裙摆蕾丝 -->
      <path
        d="M35 158c-4 6 2 10 8 8l31-8 31 8c6 2 12-2 8-8-2-4-6-5-10-4l-29 7-29-7c-4-1-8 0-10 4Z"
        fill="#FDFBF6"
      />
      <!-- 橘色刺绣线 -->
      <path
        d="M42 148c12 6 24 8 38 8s26-2 38-8"
        fill="none"
        stroke="#D97757"
        stroke-width="1.6"
        stroke-linecap="round"
        opacity="0.55"
      />
      <!-- 黑色领结 + 橘色缎带 -->
      <path d="M72 104c-6-5-12-3-12 2 0 5 6 6 12 3Z" fill="#2B2622" />
      <path d="M88 104c6-5 12-3 12 2 0 5-6 6-12 3Z" fill="#2B2622" />
      <circle cx="80" cy="106" r="2.6" fill="#D97757" />
      <path d="M80 109l-6 18 6-4 6 4-6-18Z" fill="#D97757" opacity="0.85" />

      <!-- 手臂 -->
      <path class="mascot__arm mascot__arm--l" d="M56 112c-9 3-13 11-11 19 1 5 5 6 8 2 4-6 5-14 5-20 0-2-1-3-2-1Z" fill="#FDF8F0" stroke="#E8D5BC" stroke-width="1" />
      <path class="mascot__arm mascot__arm--r" d="M104 112c9 3 13 11 11 19-1 5-5 6-8 2-4-6-5-14-5-20 0-2 1-3 2-1Z" fill="#FDF8F0" stroke="#E8D5BC" stroke-width="1" />

      <!-- 手捧的书 -->
      <g class="mascot__book">
        <rect x="64" y="118" width="32" height="22" rx="2.5" :fill="`url(#${uid}-book)`" />
        <rect x="66" y="120" width="28" height="18" rx="1.5" fill="#F6E7D2" opacity="0.16" />
        <path d="M80 120v18" stroke="#F2C46A" stroke-width="1" opacity="0.65" />
        <path
          d="M80 124c-2.5 0-4 1.6-4 3.2s1.5 3.2 4 3.2 4-1.6 4-3.2-1.5-3.2-4-3.2Zm0 1.6v3.2"
          fill="none"
          stroke="#E8A47F"
          stroke-width="1.1"
          stroke-linecap="round"
        />
      </g>
      <!-- 捧着书的手 -->
      <circle cx="61" cy="130" r="5.2" fill="#FFE9DC" stroke="#E8C4A8" stroke-width="0.8" />
      <circle cx="99" cy="130" r="5.2" fill="#FFE9DC" stroke="#E8C4A8" stroke-width="0.8" />

      <!-- 头部 -->
      <g class="mascot__head">
        <ellipse cx="80" cy="72" rx="32" ry="30" fill="#FFE9DC" />
        <ellipse cx="57" cy="84" rx="9" ry="5.5" :fill="`url(#${uid}-cheek)`" />
        <ellipse cx="103" cy="84" rx="9" ry="5.5" :fill="`url(#${uid}-cheek)`" />

        <!-- 刘海 -->
        <path
          class="mascot__bangs"
          :fill="`url(#${uid}-hair)`"
          d="M48 62c0-19 14-30 32-30s32 11 32 30c-4-7-9-11-15-12-2 7-8 11-17 11-6 0-10-3-12-8-3 7-9 11-20 9Z"
        />
        <!-- 两侧长发 -->
        <path :fill="`url(#${uid}-hair)`" d="M48 58c-7 10-8 25-6 38 2 11 1 18-3 26 6-4 9-11 9-21 0-8 1-17 4-25l-4-18Z" />
        <path :fill="`url(#${uid}-hair)`" d="M112 58c7 10 8 25 6 38-2 11-1 18 3 26-6-4-9-11-9-21 0-8-1-17-4-25l4-18Z" />

        <!-- 呆毛 -->
        <path
          class="mascot__ahoge"
          d="M79 40c-5-5-2-13 5-13 4 0 6 3 5 6"
          fill="none"
          stroke="#D97757"
          stroke-width="3.2"
          stroke-linecap="round"
        />

        <!-- 向日葵发饰 -->
        <g class="mascot__sunflower">
          <g fill="#E08A5E">
            <ellipse cx="104" cy="38" rx="4.4" ry="7" />
            <ellipse cx="104" cy="38" rx="4.4" ry="7" transform="rotate(60 104 38)" />
            <ellipse cx="104" cy="38" rx="4.4" ry="7" transform="rotate(120 104 38)" />
            <ellipse cx="104" cy="38" rx="4.4" ry="7" transform="rotate(180 104 38)" />
            <ellipse cx="104" cy="38" rx="4.4" ry="7" transform="rotate(240 104 38)" />
            <ellipse cx="104" cy="38" rx="4.4" ry="7" transform="rotate(300 104 38)" />
          </g>
          <circle cx="104" cy="38" r="4.4" fill="#F2C46A" />
          <circle cx="104" cy="38" r="2" fill="#B5651D" opacity="0.7" />
        </g>
        <!-- 黑色蝴蝶结 -->
        <g class="mascot__ribbon" fill="#2B2622">
          <path d="M112 50c-6-5-13-3-13 3 0 6 7 7 13 3Z" />
          <path d="M112 50c6-5 13-3 13 3 0 6-7 7-13 3Z" />
          <circle cx="112" cy="53" r="2.6" fill="#D97757" />
        </g>

        <!-- 眼睛 -->
        <g class="mascot__eyes">
          <g class="mascot__eye">
            <ellipse cx="67" cy="76" rx="9" ry="11" fill="#fff" />
            <ellipse cx="67" cy="77" rx="7.2" ry="9.2" :fill="`url(#${uid}-iris)`" />
            <ellipse cx="67" cy="80" rx="3.3" ry="4.2" fill="#3A2415" />
            <circle cx="64.5" cy="72" r="2.7" fill="#fff" />
            <circle cx="70" cy="82" r="1.4" fill="#fff" opacity="0.85" />
          </g>
          <g class="mascot__eye">
            <ellipse cx="93" cy="76" rx="9" ry="11" fill="#fff" />
            <ellipse cx="93" cy="77" rx="7.2" ry="9.2" :fill="`url(#${uid}-iris)`" />
            <ellipse cx="93" cy="80" rx="3.3" ry="4.2" fill="#3A2415" />
            <circle cx="90.5" cy="72" r="2.7" fill="#fff" />
            <circle cx="96" cy="82" r="1.4" fill="#fff" opacity="0.85" />
          </g>
        </g>
        <!-- 嘴 -->
        <path class="mascot__mouth" d="M76 94c2 2 6 2 8 0" stroke="#C05F3F" stroke-width="2" stroke-linecap="round" fill="none" />
        <path class="mascot__mouth mascot__mouth--happy" d="M73 92c4 6 10 6 13 0" stroke="#C05F3F" stroke-width="2" stroke-linecap="round" fill="none" />
      </g>

      <!-- 状态特效 -->
      <g class="mascot__fx mascot__fx--sleep" fill="#D97757">
        <text x="122" y="52" font-size="15" font-weight="700">z</text>
        <text x="134" y="37" font-size="11" font-weight="700">z</text>
        <text x="143" y="25" font-size="8" font-weight="700">z</text>
      </g>
      <g class="mascot__fx mascot__fx--busy">
        <circle cx="130" cy="36" r="4" fill="#D97757" />
        <circle cx="139" cy="27" r="2.6" fill="#E8A47F" />
        <circle cx="121" cy="26" r="2" fill="#F2C46A" />
      </g>
      <g class="mascot__fx mascot__fx--happy" fill="#D97757">
        <path d="M128 30l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z" opacity="0.9" />
        <path d="M140 48l2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z" opacity="0.7" />
      </g>
      <g class="mascot__fx mascot__fx--thinking" fill="#E8A47F">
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
  /* 奶油白裙子在宣纸背景上容易糊成一片：加一层很淡的投影把它托起来 */
  filter: drop-shadow(0 2px 3px rgba(46, 42, 36, 0.1));
}

.mascot.is-flipped {
  /* 用独立 scale 属性：transform 已被呼吸动画占用 */
  scale: -1 1;
}

.mascot__shadow {
  animation: mascot-shadow 3.6s ease-in-out infinite;
}

.mascot__ahoge {
  transform-origin: 83px 40px;
  animation: mascot-ahoge 2.8s ease-in-out infinite;
}

.mascot__sunflower {
  transform-origin: 104px 38px;
  animation: mascot-sunflower 4.2s ease-in-out infinite;
}

.mascot__book {
  transform-origin: 80px 125px;
  animation: mascot-book 3.6s ease-in-out infinite;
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

.mascot--busy .mascot__fx--busy {
  opacity: 1;
  animation: mascot-float 1.6s ease-in-out infinite;
}

.mascot--busy .mascot__book {
  animation: mascot-write 0.7s ease-in-out infinite alternate;
}

.mascot--thinking .mascot__fx--thinking {
  opacity: 1;
  animation: mascot-float 2.4s ease-in-out infinite;
}

.mascot--thinking .mascot__root {
  animation: mascot-tilt 3.6s ease-in-out infinite;
  transform-origin: 80px 152px;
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
    transform: translateY(-3px) scale(1.012);
  }
}

@keyframes mascot-shadow {
  0%,
  100% {
    opacity: 0.1;
    transform: scale(1);
  }
  50% {
    opacity: 0.06;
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

@keyframes mascot-sunflower {
  0%,
  100% {
    transform: rotate(-6deg);
  }
  50% {
    transform: rotate(8deg);
  }
}

@keyframes mascot-book {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-1.5px);
  }
}

@keyframes mascot-write {
  from {
    transform: translateY(0) rotate(-2deg);
  }
  to {
    transform: translateY(-2px) rotate(2deg);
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
