<script setup>
// 记忆分层 · L7 跨项目共享记忆（shared）：页面是薄壳，逻辑在 components/MemoryLayerPanel.vue
import { useRoute } from 'vue-router';
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';

const route = useRoute();
</script>

<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h2 class="page-title">L7 跨项目共享记忆</h2>
        <div class="page-subtitle">团队约定模板、可复用模式、跨项目教训</div>
      </div>
    </div>
    <MemoryLayerPanel
      layer="shared"
      scope="project"
      :project-id="String(route.query.project_id || '')"
    />
  </div>
</template>
