<script setup>
// 记忆分层 · L8 证据层（evidence）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L8 证据层" subtitle="代码、测试、Git、文档、日志">
    <MemoryLayerPanel layer="evidence" scope="platform" />
  </PageShell>
</template>
