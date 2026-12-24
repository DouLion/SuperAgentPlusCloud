<script setup>
// 记忆分层 · L6 项目经验（experience）：页面是薄壳，逻辑在 components/MemoryLayerPanel.vue
import { useRoute } from 'vue-router';
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';

const route = useRoute();
</script>

<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h2 class="page-title">L6 项目经验</h2>
        <div class="page-subtitle">项目内教训、复盘结论、踩坑记录、可复用模式</div>
      </div>
    </div>
    <MemoryLayerPanel
      layer="experience"
      scope="project"
      :project-id="String(route.query.project_id || '')"
    />
  </div>
</template>
