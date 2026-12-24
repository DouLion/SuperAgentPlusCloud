<script setup>
// 记忆分层 · L4 领域知识（domain）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L4 领域知识" subtitle="行业背景、业务概念、业务规则、领域术语、硬约束">
    <MemoryLayerPanel layer="domain" scope="platform" />
  </PageShell>
</template>
