<script setup>
// 通用 404：地址不存在就是不存在，不静默跳转到平台总览。
// 项目侧保留字（platform 当项目）另有 ProjectMissing 页。
import { useRouter } from 'vue-router';
import PageShell from '../../components/PageShell.vue';
import EmptyState from '../../components/EmptyState.vue';

const router = useRouter();

function backToPlatform() {
  router.push({ name: 'platform-overview' });
}
</script>

<template>
  <PageShell title="页面不存在" subtitle="这个地址没有对应的页面">
    <EmptyState description="链接可能已失效或地址写错了。平台侧入口在「总览」。">
      <el-button size="small" @click="backToPlatform">去平台总览</el-button>
    </EmptyState>
  </PageShell>
</template>