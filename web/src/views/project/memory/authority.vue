<script setup>
// 记忆分层 · L5 项目权威记录（authority）：页面是薄壳，逻辑在 components/MemoryLayerPanel.vue
import { useRoute } from 'vue-router';
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';

const route = useRoute();
</script>

<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h2 class="page-title">L5 项目权威记录</h2>
        <div class="page-subtitle">主干、约定、契约、任务、已确认决定</div>
      </div>
    </div>
    <MemoryLayerPanel
      layer="authority"
      scope="project"
      :project-id="String(route.query.project_id || '')"
    />
  </div>
</template>
