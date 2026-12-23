<script setup>
// 筛选栏：输入 / 选择 + 查询 / 重置。查询列表统一分页，筛选变化重置第一页。
defineEmits(['search', 'reset']);
</script>

<template>
  <div class="filter-bar">
    <div class="filter-bar__fields">
      <slot />
    </div>
    <div v-if="$slots.actions" class="filter-bar__actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
.filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sap-gap);
  flex-wrap: wrap;
  padding: var(--sap-gap) var(--sap-pad);
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
}

.filter-bar__fields {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
  min-width: 0;
}

.filter-bar__actions {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
}
</style>
