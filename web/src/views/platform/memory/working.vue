<script setup>
// 记忆分层 · L1 会话工作记忆（working）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L1 会话工作记忆" subtitle="当前目标、不做范围、已改文件、待决问题">
    <MemoryLayerPanel layer="working" scope="platform" />
  </PageShell>
</template>
