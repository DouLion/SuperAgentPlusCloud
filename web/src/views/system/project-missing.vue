<script setup>
// 项目侧 404：'platform' 是平台侧的名字，不是项目 ID。
// 任何把它当项目的入口（旧路径 /project/platform、?project_id=platform、后端 href）
// 都落在这里，明确报「项目不存在」，不拿平台侧页面顶替。
import { useRouter } from 'vue-router';
import PageShell from '../../components/PageShell.vue';
import EmptyState from '../../components/EmptyState.vue';

const router = useRouter();

function backToList() {
  router.push({ name: 'platform-overview' });
}
</script>

<template>
  <PageShell title="项目不存在" subtitle="这个地址不是有效的项目">
    <EmptyState description="项目 ID 无效：platform 是平台侧的名字，不是项目。项目侧页面出错就停在这里，不跳平台侧。">
      <el-button size="small" @click="backToList">返回项目列表</el-button>
    </EmptyState>
  </PageShell>
</template>