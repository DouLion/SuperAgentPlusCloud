<script setup>
// 模型管理：配置多个模型，指定当前使用哪一个。切换后 AI 调用立即生效。
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';

const loading = ref(false);
const saving = ref(false);
const error = ref('');
const models = ref([]);
const active = ref(null);

const PROVIDERS = [
  { value: 'openai', label: 'OpenAI 兼容' },
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'ollama', label: 'Ollama（本地）' },
  { value: 'other', label: '其他' },
];
const PROVIDER_TEXT = Object.fromEntries(PROVIDERS.map((one) => [one.value, one.label]));

const dialogVisible = ref(false);
const editingId = ref('');
const form = reactive({
  name: '',
  provider: 'deepseek',
  base_url: '',
  api_key: '',
  model: '',
  is_default: false,
});

const activeModel = computed(() => models.value.find((one) => one.is_default) || null);

function fillForm(model = null) {
  form.name = model?.name ?? '';
  form.provider = model?.provider ?? 'deepseek';
  form.base_url = model?.base_url ?? '';
  form.api_key = '';
  form.model = model?.model ?? '';
  form.is_default = model?.is_default ?? false;
  editingId.value = model?.model_id ?? '';
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await api.listLlmModels();
    models.value = data.items ?? [];
    active.value = data.active ?? null;
  } catch (err) {
    error.value = errorMessage(err, '加载模型失败');
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  fillForm();
  dialogVisible.value = true;
}

function openEdit(model) {
  fillForm(model);
  dialogVisible.value = true;
}

async function save() {
  if (!form.name.trim() || !form.base_url.trim() || !form.model.trim()) {
    ElMessage.warning('名称、地址、模型名都必填');
    return;
  }
  saving.value = true;
  try {
    const payload = {
      name: form.name.trim(),
      provider: form.provider,
      base_url: form.base_url.trim(),
      model: form.model.trim(),
      is_default: form.is_default,
    };
    // 留空表示不修改已有密钥
    if (form.api_key.trim()) payload.api_key = form.api_key.trim();

    if (editingId.value) {
      await api.updateLlmModel(editingId.value, payload);
      ElMessage.success('已保存');
    } else {
      await api.createLlmModel(payload);
      ElMessage.success('已新增');
    }
    dialogVisible.value = false;
    await load();
  } catch (err) {
    error.value = errorMessage(err, '保存失败');
  } finally {
    saving.value = false;
  }
}

async function activate(model) {
  try {
    await api.activateLlmModel(model.model_id);
    ElMessage.success(`当前模型已切换为「${model.name}」`);
    await load();
  } catch (err) {
    error.value = errorMessage(err, '切换失败');
  }
}

async function remove(model) {
  try {
    await ElMessageBox.confirm(`删除模型「${model.name}」？`, '删除', { type: 'warning' });
  } catch {
    return;
  }
  try {
    await api.deleteLlmModel(model.model_id);
    ElMessage.success('已删除');
    await load();
  } catch (err) {
    error.value = errorMessage(err, '删除失败');
  }
}

onMounted(load);
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">模型管理</h2>
        <div class="page-subtitle">可配置多个模型；「当前使用」只有一个，切换后 AI 调用立即生效</div>
      </div>
      <div class="head-actions">
        <el-button size="small" @click="load">刷新</el-button>
        <el-button size="small" type="primary" @click="openCreate">新增模型</el-button>
      </div>
    </div>

    <el-alert v-if="error" type="error" show-icon :closable="false" :title="error" class="error-alert" />

    <div v-if="activeModel" class="active-card">
      <div class="active-card__label">当前使用</div>
      <div class="active-card__name">{{ activeModel.name }}</div>
      <div class="active-card__meta">
        {{ PROVIDER_TEXT[activeModel.provider] || activeModel.provider }} · {{ activeModel.model }} ·
        {{ activeModel.base_url }}
      </div>
    </div>
    <el-alert v-else type="info" :closable="false" show-icon title="还没有指定当前模型：AI 功能会继续用环境变量 / config.json 的配置。" class="error-alert" />

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">已配置模型</span>
        <span class="muted">共 {{ models.length }} 个</span>
      </div>

      <el-table :data="models" size="small" border>
        <el-table-column label="名称" min-width="140" prop="name" />
        <el-table-column label="服务商" width="120">
          <template #default="{ row }">{{ PROVIDER_TEXT[row.provider] || row.provider }}</template>
        </el-table-column>
        <el-table-column label="模型" min-width="140" prop="model" />
        <el-table-column label="地址" min-width="200">
          <template #default="{ row }">
            <span class="mono">{{ row.base_url }}</span>
          </template>
        </el-table-column>
        <el-table-column label="密钥" width="110">
          <template #default="{ row }">
            <span v-if="row.has_api_key" class="mono">{{ row.api_key_masked }}</span>
            <span v-else class="muted">未配置</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="80">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'active' ? 'success' : 'info'" effect="plain">
              {{ row.status === 'active' ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="230">
          <template #default="{ row }">
            <el-tag v-if="row.is_default" size="small" type="primary" effect="dark">当前</el-tag>
            <el-button v-else size="small" text type="primary" @click="activate(row)">设为当前</el-button>
            <el-button size="small" text @click="openEdit(row)">编辑</el-button>
            <el-button size="small" text type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <EmptyState v-if="!models.length" description="还没有配置模型" />
    </div>

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑模型' : '新增模型'" width="520px">
      <el-form label-width="90px" size="small">
        <el-form-item label="名称" required>
          <el-input v-model="form.name" placeholder="如：DeepSeek 主模型" />
        </el-form-item>
        <el-form-item label="服务商">
          <el-select v-model="form.provider" style="width: 100%">
            <el-option v-for="one in PROVIDERS" :key="one.value" :label="one.label" :value="one.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="地址" required>
          <el-input v-model="form.base_url" placeholder="https://api.deepseek.com/v1" />
        </el-form-item>
        <el-form-item label="模型名" required>
          <el-input v-model="form.model" placeholder="deepseek-chat" />
        </el-form-item>
        <el-form-item label="API Key">
          <el-input
            v-model="form.api_key"
            type="password"
            show-password
            :placeholder="editingId ? '留空表示不修改' : '可留空，之后补'"
          />
        </el-form-item>
        <el-form-item label="设为当前">
          <el-switch v-model="form.is_default" />
          <span class="muted" style="margin-left: 8px">保存后立即生效</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button size="small" @click="dialogVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.error-alert {
  margin-bottom: 12px;
}

.head-actions {
  display: flex;
  gap: 8px;
}

.active-card {
  margin-bottom: 12px;
  padding: 14px 16px;
  border: 1px solid var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
  border-radius: 6px;
}

.active-card__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-bottom: 4px;
}

.active-card__name {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 4px;
}

.active-card__meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.mono {
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
}
</style>