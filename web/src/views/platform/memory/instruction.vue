<script setup>
// 记忆分层 · L0 指令入口（instruction）：跨项目视角，逻辑在 components/MemoryLayerPanel.vue
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';
import PageShell from '../../../components/PageShell.vue';
</script>

<template>
  <PageShell title="L0 指令入口" subtitle="AGENTS.md 与目录约定：稳定边界、命令、记忆规则">
    <MemoryLayerPanel layer="instruction" scope="platform" />
  </PageShell>
</template>
