<script setup>
// 记忆分层 · L5 项目权威记录（authority）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L5 项目权威记录" subtitle="主干、约定、契约、任务、已确认决定">
    <MemoryLayerPanel layer="authority" scope="platform" />
  </PageShell>
</template>
