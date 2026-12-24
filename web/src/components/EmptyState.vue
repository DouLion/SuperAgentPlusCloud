<script setup>
const props = defineProps({
  description: { type: String, default: '暂无数据' },
  height: { type: String, default: '120px' },
  // 插画尺寸：空状态只是提示，不该占掉半屏
  imageSize: { type: Number, default: 56 },
});
</script>

<template>
  <div class="empty-state" :style="{ minHeight: height }">
    <el-empty :description="description" :image-size="props.imageSize">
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
  padding: 12px var(--sap-pad);
}
</style>
