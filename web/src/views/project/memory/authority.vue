<script setup>
// 记忆分层 · L5 项目权威记录（authority）：页面是薄壳，逻辑在 components/MemoryLayerPanel.vue
import { useRoute } from 'vue-router';
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';

const route = useRoute();
</script>

<template>
  <div class="page">
    <div class="page-header">
      <h2 class="page-title">L5 项目权威记录</h2>
    </div>
    <MemoryLayerPanel
      layer="authority"
      scope="project"
      :project-id="String(route.query.project_id || '')"
    />
  </div>
</template>
