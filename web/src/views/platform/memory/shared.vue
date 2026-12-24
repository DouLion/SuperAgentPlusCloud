<script setup>
// 记忆分层 · L7 跨项目共享记忆（shared）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L7 跨项目共享记忆">
    <MemoryLayerPanel layer="shared" scope="platform" />
  </PageShell>
</template>
