<script setup>
// 页面壳：标题 + 副标题 + 右侧操作区 + 内容区。所有页面共用，不自创布局。
defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
});
</script>

<template>
  <div class="page-shell">
    <header class="page-shell__head">
      <div class="page-shell__heading">
        <h2 class="page-shell__title">{{ title }}</h2>
        <p v-if="subtitle" class="page-shell__sub">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.actions" class="page-shell__actions">
        <slot name="actions" />
      </div>
    </header>

    <div class="page-shell__body">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.page-shell {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  height: 100%;
  min-height: 0;
  padding: var(--sap-pad);
}

.page-shell__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--sap-gap);
  flex-wrap: wrap;
}

.page-shell__heading {
  min-width: 0;
}

.page-shell__title {
  margin: 0;
  font-size: var(--sap-font-xl);
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--sap-text);
}

.page-shell__sub {
  margin: 4px 0 0;
  font-size: var(--sap-font-sm);
  color: var(--sap-muted);
}

.page-shell__actions {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
}

.page-shell__body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  overflow: auto;
}
</style>