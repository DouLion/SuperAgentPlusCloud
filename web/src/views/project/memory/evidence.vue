<script setup>
// 记忆分层 · L8 证据层（evidence）：页面是薄壳，逻辑在 components/MemoryLayerPanel.vue
import { useRoute } from 'vue-router';
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';

const route = useRoute();
</script>

<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h2 class="page-title">L8 证据层</h2>
        <div class="page-subtitle">代码、测试、Git、文档、日志</div>
      </div>
    </div>
    <MemoryLayerPanel
      layer="evidence"
      scope="project"
      :project-id="String(route.query.project_id || '')"
    />
  </div>
</template>
