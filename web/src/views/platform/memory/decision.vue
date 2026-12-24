<script setup>
// 记忆分层 · L3 项目决策记忆（decision）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L3 项目决策记忆">
    <MemoryLayerPanel layer="decision" scope="platform" />
  </PageShell>
</template>
