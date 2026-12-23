<script setup>
// 面板：标题 + 内容 + 可选右侧操作。区块之间统一 8px 间距。
defineProps({
  title: { type: String, default: '' },
});
</script>

<template>
  <section class="panel">
    <header v-if="title || $slots.extra" class="panel__head">
      <h3 v-if="title" class="panel__title">{{ title }}</h3>
      <div v-if="$slots.extra" class="panel__extra">
        <slot name="extra" />
      </div>
    </header>

    <div class="panel__body">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding: var(--sap-pad);
  background: var(--sap-bg-card);
  /* 色块承载结构，不用边界线：面板比区域浅一档 */
  border-radius: var(--sap-radius);
}

.panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sap-gap);
}

.panel__title {
  margin: 0;
  font-size: var(--sap-font-md);
  font-weight: 600;
  color: var(--sap-text);
}

.panel__extra {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
}

.panel__body {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  min-width: 0;
}
</style>
