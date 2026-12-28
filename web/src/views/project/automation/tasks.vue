<script setup>
// 项目侧自动化任务：只列本项目，逻辑与平台侧共用 components/AutomationPanel.vue
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AutomationPanel from '../../../components/AutomationPanel.vue';

const route = useRoute();
const projectId = computed(() => String(route.query.project_id || ''));
</script>

<template>
  <AutomationPanel scope="project" :project-id="projectId" />
</template>
