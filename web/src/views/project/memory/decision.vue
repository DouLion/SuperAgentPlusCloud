<script setup>
// 记忆分层 · L3 项目决策记忆（decision）：页面是薄壳，逻辑在 components/MemoryLayerPanel.vue
import { useRoute } from 'vue-router';
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';

const route = useRoute();
</script>

<template>
  <div class="page">
    <div class="page-header">
      <h2 class="page-title">L3 项目决策记忆</h2>
    </div>
    <MemoryLayerPanel
      layer="decision"
      scope="project"
      :project-id="String(route.query.project_id || '')"
    />
  </div>
</template>
