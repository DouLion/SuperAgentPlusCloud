<script setup>
// 记忆分层 · L4 领域知识（domain）：页面是薄壳，逻辑在 components/MemoryLayerPanel.vue
import { useRoute } from 'vue-router';
import MemoryLayerPanel from '../../../components/MemoryLayerPanel.vue';

const route = useRoute();
</script>

<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h2 class="page-title">L4 领域知识</h2>
        <div class="page-subtitle">行业背景、业务概念、业务规则、领域术语、硬约束</div>
      </div>
    </div>
    <MemoryLayerPanel
      layer="domain"
      scope="project"
      :project-id="String(route.query.project_id || '')"
    />
  </div>
</template>
