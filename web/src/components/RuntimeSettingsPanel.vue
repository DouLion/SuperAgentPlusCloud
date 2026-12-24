<script setup>
// 运行期配置面板：除 SAP_CENTER_PORT / SAP_CENTER_HOST / SAP_CENTER_DB 之外的配置都在这里改。
// 配置存在 Center 的 settings 表里——部署时只要有一个数据库，不用再拷配置文件。
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../api.js';
import Panel from './Panel.vue';

const loading = ref(false);
const saving = ref(false);
const items = ref([]);
const startup = ref(null);
const form = reactive({});

/** 密钥类字段：接口只给「已配置」，输入框留空表示不改。 */
const secretKeys = computed(() => new Set(items.value.filter((one) => one.secret).map((one) => one.key)));

const editable = computed(() => items.value.filter((one) => !one.secret));
const secrets = computed(() => items.value.filter((one) => one.secret));

async function load() {
  loading.value = true;
  try {
    const result = await api.listSettings();
    items.value = result.settings || [];
    startup.value = result.startup || null;
    for (const one of items.value) {
      form[one.key] = one.secret ? '' : (one.value ?? '');
    }
  } catch (err) {
    ElMessage.error(errorMessage(err, '读取配置失败'));
  } finally {
    loading.value = false;
  }
}

async function save() {
  saving.value = true;
  try {
    const values = {};
    for (const one of editable.value) values[one.key] = form[one.key];
    // 密钥只在填了内容时才提交，留空表示保持原值
    for (const one of secrets.value) {
      if (String(form[one.key] || '').trim() !== '') values[one.key] = String(form[one.key]).trim();
    }
    await api.updateSettings(values);
    ElMessage.success('配置已保存');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存配置失败'));
  } finally {
    saving.value = false;
  }
}

function fieldType(key) {
  if (key.endsWith('timeout_ms')) return 'number';
  return 'text';
}

onMounted(load);
</script>

<template>
  <Panel title="运行配置" v-loading="loading">
    <template #extra>
      <el-button size="small" :loading="saving" type="primary" @click="save">保存</el-button>
    </template>

    <div class="runtime__hint">
      配置存在 Center 的数据库里，换机器只要带一个数据库。下面这三项只从环境变量读，改完要重启。
    </div>

    <div v-if="startup" class="runtime__startup">
      <span class="runtime__startup-item">
        <span class="muted">SAP_CENTER_PORT</span>
        <span class="mono">{{ startup.port || '（默认 8787）' }}</span>
      </span>
      <span class="runtime__startup-item">
        <span class="muted">SAP_CENTER_HOST</span>
        <span class="mono">{{ startup.host || '（默认 0.0.0.0）' }}</span>
      </span>
      <span class="runtime__startup-item">
        <span class="muted">SAP_CENTER_DB</span>
        <span class="mono">{{ startup.db || '（默认 center/data/center.db）' }}</span>
      </span>
    </div>

    <el-form label-width="140px" class="runtime__form">
      <el-form-item v-for="one in editable" :key="one.key" :label="one.label">
        <el-input
          v-if="fieldType(one.key) === 'number'"
          v-model.number="form[one.key]"
          type="number"
          style="width: 100%"
        />
        <el-input v-else v-model="form[one.key]" style="width: 100%" />
      </el-form-item>

      <el-form-item v-for="one in secrets" :key="one.key" :label="one.label">
        <el-input
          v-model="form[one.key]"
          type="password"
          show-password
          :placeholder="one.configured ? '已配置，留空表示不修改' : '未配置'"
          style="width: 100%"
        />
      </el-form-item>
    </el-form>
  </Panel>
</template>

<style scoped>
.runtime__hint {
  font-size: var(--sap-font-sm);
  color: var(--sap-text-2);
  line-height: 1.6;
  margin-bottom: var(--sap-gap);
}

.runtime__startup {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sap-gap);
  padding: var(--sap-pad);
  margin-bottom: var(--sap-gap);
  background: var(--sap-bg-inset);
  border-radius: var(--sap-radius);
  font-size: var(--sap-font-xs);
}

.runtime__startup-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.runtime__form {
  margin-top: var(--sap-gap);
}
</style>