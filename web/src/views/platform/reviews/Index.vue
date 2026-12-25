<script setup>
// P3 §5 全局评审列表：/sap-cloud/reviews 跨项目入口。
// 复用 Reviews.vue 的 `global` 模式（P3-spec §4.2 / §5）：
// - 默认 project_id=all + status=awaiting + sort=sla；
// - 项目筛选 / 状态 / 提交人 / SLA 排序 / include_history 开关；
// - 跨项目分页“加载更多”（offset 累加，has_more 控制）；
// - 深链 ?project_id=all&status=&submitter=&sort=&include_history=；
// - 点行进 /project/:id/review/:submissionId（行内 href 优先）。
// 行集、筛选、分页与空/加载/错误态全部由 Reviews.vue 负责，本文件只做路由壳。
import Reviews from '../../project/execution/reviews.vue';
</script>

<template>
  <Reviews global />
</template>
