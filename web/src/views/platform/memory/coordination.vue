<script setup>
// 记忆分层 · L2 项目协作记忆（coordination）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L2 项目协作记忆">
    <MemoryLayerPanel layer="coordination" scope="platform" />
  </PageShell>
</template>
