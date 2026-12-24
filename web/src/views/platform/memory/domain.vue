<script setup>
// 记忆分层 · L4 领域知识（domain）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L4 领域知识">
    <MemoryLayerPanel layer="domain" scope="platform" />
  </PageShell>
</template>
