<script setup>
// 记忆分层 · L0 指令入口（instruction）：页面是薄壳，逻辑在 components/MemoryLayerPanel.vue
import { useRoute } from 'vue-router';
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';

const route = useRoute();
</script>

<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h2 class="page-title">L0 指令入口</h2>
        <div class="page-subtitle">AGENTS.md 与目录约定：稳定边界、命令、记忆规则</div>
      </div>
    </div>
    <MemoryLayerPanel
      layer="instruction"
      scope="project"
      :project-id="String(route.query.project_id || '')"
    />
  </div>
</template>
