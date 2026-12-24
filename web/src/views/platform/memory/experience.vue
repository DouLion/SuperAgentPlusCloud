<script setup>
// 记忆分层 · L6 项目经验（experience）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L6 项目经验" subtitle="项目内教训、复盘结论、踩坑记录、可复用模式">
    <MemoryLayerPanel layer="experience" scope="platform" />
  </PageShell>
</template>
