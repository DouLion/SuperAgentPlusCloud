<script setup>
// 记忆分层 · L2 项目协作记忆（coordination）：页面是薄壳，逻辑在 components/MemoryLayerPanel.vue
import { useRoute } from 'vue-router';
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';

const route = useRoute();
</script>

<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h2 class="page-title">L2 项目协作记忆</h2>
        <div class="page-subtitle">MPAC 意图、冲突、文件状态、参与者</div>
      </div>
    </div>
    <MemoryLayerPanel
      layer="coordination"
      scope="project"
      :project-id="String(route.query.project_id || '')"
    />
  </div>
</template>
