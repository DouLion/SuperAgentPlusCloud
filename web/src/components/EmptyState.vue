<script setup>
defineProps({
  description: { type: String, default: '暂无数据' },
  height: { type: String, default: '220px' },
});
</script>

<template>
  <div class="empty-state" :style="{ minHeight: height }">
    <el-empty :description="description">
      <slot />
    </el-empty>
  </div>
</template>

<style scoped>
.empty-state {
  display: flex;
  align-items: center;
  justify-content: center;
  /* 空状态也是色块，不用虚线框：与面板同一层色差 */
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
  padding: var(--sap-pad);
}
</style>
