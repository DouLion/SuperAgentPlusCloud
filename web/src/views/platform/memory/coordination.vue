<script setup>
// 记忆分层 · L2 项目协作记忆（coordination）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L2 项目协作记忆" subtitle="MPAC 意图、冲突、文件状态、参与者">
    <MemoryLayerPanel layer="coordination" scope="platform" />
  </PageShell>
</template>
