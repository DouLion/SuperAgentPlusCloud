<script setup>
// 记忆分层 · L1 会话工作记忆（working）：页面是薄壳，逻辑在 components/MemoryLayerPanel.vue
import { useRoute } from 'vue-router';
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';

const route = useRoute();
</script>

<template>
  <div class="page">
    <div class="page-header">
      <h2 class="page-title">L1 会话工作记忆</h2>
    </div>
    <MemoryLayerPanel
      layer="working"
      scope="project"
      :project-id="String(route.query.project_id || '')"
    />
  </div>
</template>
