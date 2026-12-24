<script setup>
// 项目数据源：登记 AI 助手能查的业务接口（连接 + 白名单动作）。
// 模型只看到动作名和参数说明；地址与 token 只在 Center 服务端使用，不会进模型上下文。
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import EmptyState from '../../../components/EmptyState.vue';
import Panel from '../../../components/Panel.vue';

const route = useRoute();
const projectId = computed(() => String(route.query?.project_id || ''));

const loading = ref(false);
const sources = ref([]);
const endpoints = ref([]);
const testing = ref(false);
const testResult = ref(null);

const sourceDialog = ref(false);
const sourceSaving = ref(false);
const sourceForm = reactive({
  source_id: '',
  name: '',
  kind: 'http',
  base_url: '',
  host: '',
  port: 3306,
  schema: '',
  user: '',
  password: '',
  auth_mode: 'none',
  token: '',
  header_name: '',
  header_value: '',
  description: '',
  enabled: true,
});

const endpointDialog = ref(false);
const endpointSaving = ref(false);
const endpointForm = reactive({
  endpoint_id: '',
  source_id: '',
  name: '',
  method: 'GET',
  path: '',
  summary: '',
  result_hint: '',
  enabled: true,
});
const endpointParamsText = ref('');

const activeSourceId = ref('');

const KIND_LABELS = {
  http: 'HTTP 接口',
  sqlite: 'SQLite',
  mysql: 'MySQL',
  sqlserver: 'SQL Server',
  dm: '达梦',
};

function kindLabel(kind) {
  return KIND_LABELS[kind] || kind;
}

const endpointsBySource = computed(() => {
  const map = new Map();
  for (const endpoint of endpoints.value) {
    if (!map.has(endpoint.source_id)) map.set(endpoint.source_id, []);
    map.get(endpoint.source_id).push(endpoint);
  }
  return map;
});

async function load() {
  if (!projectId.value) return;
  loading.value = true;
  try {
    const result = await api.listDataSources(projectId.value);
    sources.value = result.sources || [];
    endpoints.value = result.endpoints || [];
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载数据源失败'));
  } finally {
    loading.value = false;
  }
}

function openSource(row) {
  Object.assign(sourceForm, {
    source_id: row?.source_id || '',
    name: row?.name || '',
    kind: row?.kind || 'http',
    base_url: row?.base_url || '',
    host: row?.host || '',
    port: row?.port || 3306,
    schema: row?.schema || '',
    user: row?.user || '',
    password: '',
    auth_mode: row?.auth_mode || 'none',
    token: '',
    header_name: '',
    header_value: '',
    description: row?.description || '',
    enabled: row ? row.enabled : true,
  });
  sourceDialog.value = true;
}

async function saveSource() {
  const needsPath = sourceForm.kind === 'sqlite';
  const needsHost = ['mysql', 'sqlserver', 'dm'].includes(sourceForm.kind);
  if (!sourceForm.name.trim()) {
    ElMessage.warning('请填名称');
    return;
  }
  if (needsPath && !sourceForm.base_url.trim()) {
    ElMessage.warning('请填数据库文件路径');
    return;
  }
  if (needsHost && !sourceForm.host.trim()) {
    ElMessage.warning('请填数据库地址');
    return;
  }
  if (!needsPath && !needsHost && !sourceForm.base_url.trim()) {
    ElMessage.warning('请填接口地址');
    return;
  }
  sourceSaving.value = true;
  try {
    const payload = {
      project_id: projectId.value,
      name: sourceForm.name.trim(),
      kind: sourceForm.kind,
      description: sourceForm.description.trim(),
      enabled: sourceForm.enabled,
    };
    if (sourceForm.kind === 'sqlite') {
      payload.base_url = sourceForm.base_url.trim();
      payload.path = sourceForm.base_url.trim();
    } else if (['mysql', 'sqlserver', 'dm'].includes(sourceForm.kind)) {
      payload.base_url = sourceForm.kind;
      payload.host = sourceForm.host.trim();
      payload.port = Number(sourceForm.port) || 3306;
      payload.schema = sourceForm.schema.trim();
      payload.user = sourceForm.user.trim();
      if (sourceForm.password.trim()) payload.password = sourceForm.password.trim();
    } else {
      payload.base_url = sourceForm.base_url.trim();
      payload.auth_mode = sourceForm.auth_mode;
      if (sourceForm.token.trim()) payload.token = sourceForm.token.trim();
      if (sourceForm.header_name.trim()) payload.header_name = sourceForm.header_name.trim();
      if (sourceForm.header_value.trim()) payload.header_value = sourceForm.header_value.trim();
    }

    if (sourceForm.source_id) {
      await api.updateDataSource(sourceForm.source_id, payload);
      ElMessage.success('数据源已更新');
    } else {
      const created = await api.createDataSource(payload);
      ElMessage.success(`数据源已创建：${created.name}`);
    }
    sourceDialog.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存数据源失败'));
  } finally {
    sourceSaving.value = false;
  }
}

async function removeSource(row) {
  try {
    await ElMessageBox.confirm(
      `删除数据源「${row.name}」？它下面的 ${endpoints.value.filter((one) => one.source_id === row.source_id).length} 个数据动作会一起删除。`,
      '删除数据源',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  try {
    await api.deleteDataSource(row.source_id);
    ElMessage.success('已删除');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '删除失败'));
  }
}

function openEndpoint(source, row) {
  Object.assign(endpointForm, {
    endpoint_id: row?.endpoint_id || '',
    source_id: source.source_id,
    name: row?.name || '',
    method: row?.method || 'GET',
    path: row?.path || '',
    summary: row?.summary || '',
    result_hint: row?.result_hint || '',
    enabled: row ? row.enabled : true,
  });
  endpointParamsText.value = row?.param_schema ? JSON.stringify(row.param_schema, null, 2) : '{\n  "unitcd": {\n    "type": "string",\n    "description": "参数说明"\n  }\n}';
  endpointDialog.value = true;
}

async function saveEndpoint() {
  if (!endpointForm.name.trim() || !endpointForm.path.trim()) {
    ElMessage.warning('动作名和路径都要填');
    return;
  }
  let paramSchema = {};
  try {
    paramSchema = endpointParamsText.value.trim() ? JSON.parse(endpointParamsText.value) : {};
  } catch {
    ElMessage.warning('参数说明必须是合法 JSON');
    return;
  }
  endpointSaving.value = true;
  try {
    const payload = {
      name: endpointForm.name.trim(),
      method: endpointForm.method,
      path: endpointForm.path.trim(),
      summary: endpointForm.summary.trim(),
      param_schema: paramSchema,
      result_hint: endpointForm.result_hint.trim(),
      enabled: endpointForm.enabled,
    };
    if (endpointForm.endpoint_id) {
      await api.updateDataEndpoint(endpointForm.endpoint_id, payload);
      ElMessage.success('数据动作已更新');
    } else {
      await api.createDataEndpoint(endpointForm.source_id, payload);
      ElMessage.success('数据动作已创建');
    }
    endpointDialog.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存数据动作失败'));
  } finally {
    endpointSaving.value = false;
  }
}

async function removeEndpoint(row) {
  try {
    await ElMessageBox.confirm(`删除数据动作「${row.name}」？`, '删除数据动作', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }
  try {
    await api.deleteDataEndpoint(row.endpoint_id);
    ElMessage.success('已删除');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '删除失败'));
  }
}

function openTest(endpoint) {
  activeSourceId.value = endpoint.source_id;
  testResult.value = { endpoint: endpoint.name, text: '正在查询…', loading: true };
  testing.value = true;
  api.queryData({ project_id: projectId.value, endpoint: endpoint.name, params: {} })
    .then((result) => {
      testResult.value = {
        endpoint: endpoint.name,
        ok: result.ok,
        status: result.status,
        error: result.error || '',
        data: result.data,
        loading: false,
      };
    })
    .catch((err) => {
      testResult.value = { endpoint: endpoint.name, ok: false, error: errorMessage(err, '查询失败'), loading: false };
    })
    .finally(() => {
      testing.value = false;
    });
}

onMounted(load);
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">数据源</h2>
        <p class="page-subtitle">
          登记 AI 助手能查的业务接口。模型只看到「动作名 + 参数说明」，地址与 token 只在服务端使用。
        </p>
      </div>
      <div class="header-actions">
        <el-button size="small" @click="load">刷新</el-button>
        <el-button type="primary" size="small" @click="openSource()">新增数据源</el-button>
      </div>
    </div>

    <EmptyState v-if="!loading && sources.length === 0" description="这个项目还没有数据源">
      <el-button type="primary" plain @click="openSource()">登记第一个数据源</el-button>
    </EmptyState>

    <template v-else>
      <Panel v-for="source in sources" :key="source.source_id" :title="source.name">
        <template #extra>
          <el-tag size="small" effect="plain" :type="source.enabled ? 'success' : 'info'">
            {{ source.enabled ? '启用' : '停用' }}
          </el-tag>
          <el-tag size="small" effect="plain">{{ kindLabel(source.kind) }}</el-tag>
          <el-button size="small" text type="primary" @click="openSource(source)">编辑</el-button>
          <el-button v-if="source.kind === 'http'" size="small" text type="primary" @click="openEndpoint(source)">加动作</el-button>
          <el-button size="small" text type="danger" @click="removeSource(source)">删除</el-button>
        </template>

        <div class="source-meta">
          <span class="muted mono">{{ source.base_url }}</span>
          <span v-if="source.kind === 'http'" class="muted">鉴权：{{ source.auth_mode === 'none' ? '无' : source.auth_mode === 'bearer' ? 'Bearer token' : '自定义请求头' }}</span>
          <span v-else class="muted">只读直连，AI 用 sap_db_query 查</span>
          <el-tag v-if="!source.has_token && source.auth_mode !== 'none'" size="small" effect="plain" type="warning">
            还没填 token
          </el-tag>
        </div>
        <div v-if="source.description" class="source-desc muted">{{ source.description }}</div>

        <el-table v-if="(endpointsBySource.get(source.source_id) || []).length" :data="endpointsBySource.get(source.source_id)" size="small">
          <el-table-column label="动作名" width="220">
            <template #default="{ row }">
              <span class="mono">{{ row.name }}</span>
            </template>
          </el-table-column>
          <el-table-column label="方法" width="80">
            <template #default="{ row }">
              <el-tag size="small" effect="plain">{{ row.method }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="路径" min-width="240">
            <template #default="{ row }">
              <span class="mono">{{ row.path }}</span>
            </template>
          </el-table-column>
          <el-table-column label="说明" min-width="180">
            <template #default="{ row }">{{ row.summary || '—' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="180" align="right">
            <template #default="{ row }">
              <el-button size="small" text type="primary" @click="openTest(row)">试查</el-button>
              <el-button size="small" text type="primary" @click="openEndpoint(source, row)">编辑</el-button>
              <el-button size="small" text type="danger" @click="removeEndpoint(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <EmptyState v-else description="这个数据源还没有登记动作" :height="'80px'" />
      </Panel>
    </template>

    <!-- 试查结果 -->
    <Panel v-if="testResult" title="试查结果">
      <div class="test-result">
        <el-tag size="small" effect="plain" :type="testResult.ok ? 'success' : 'warning'">
          {{ testResult.loading ? '查询中' : testResult.ok ? '成功' : '失败' }}
        </el-tag>
        <span class="mono">{{ testResult.endpoint }}</span>
        <span v-if="testResult.status" class="muted">HTTP {{ testResult.status }}</span>
      </div>
      <pre v-if="testResult.error" class="test-result__pre">{{ testResult.error }}</pre>
      <pre v-else-if="testResult.data" class="test-result__pre">{{ JSON.stringify(testResult.data, null, 2) }}</pre>
    </Panel>

    <!-- 数据源编辑 -->
    <el-dialog v-model="sourceDialog" :title="sourceForm.source_id ? '编辑数据源' : '新增数据源'" width="560px">
      <el-form :model="sourceForm" label-width="96px">
        <el-form-item label="名称" required>
          <el-input v-model="sourceForm.name" placeholder="例如：SKBY2 后端" />
        </el-form-item>
        <el-form-item label="类型" required>
          <el-radio-group v-model="sourceForm.kind">
            <el-radio-button value="http">HTTP 接口</el-radio-button>
            <el-radio-button value="sqlite">SQLite</el-radio-button>
            <el-radio-button value="mysql">MySQL</el-radio-button>
            <el-radio-button value="sqlserver">SQL Server</el-radio-button>
            <el-radio-button value="dm">达梦</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="sourceForm.kind === 'http'" label="地址" required>
          <el-input v-model="sourceForm.base_url" placeholder="http://127.0.0.1:18888" />
        </el-form-item>
        <el-form-item v-if="sourceForm.kind === 'sqlite'" label="数据库文件" required>
          <el-input v-model="sourceForm.base_url" placeholder="D:\TzxProject\Dats\SKBY\data\skby2.db" />
        </el-form-item>
        <template v-if="['mysql', 'sqlserver', 'dm'].includes(sourceForm.kind)">
          <el-form-item label="地址" required>
            <el-input v-model="sourceForm.host" placeholder="192.168.0.7" />
          </el-form-item>
          <el-form-item label="端口">
            <el-input-number v-model="sourceForm.port" :min="1" :max="65535" style="width: 100%" />
          </el-form-item>
          <el-form-item label="库 / 模式">
            <el-input v-model="sourceForm.schema" placeholder="SKBY_MODEL" />
          </el-form-item>
          <el-form-item label="用户">
            <el-input v-model="sourceForm.user" placeholder="root" />
          </el-form-item>
          <el-form-item label="密码">
            <el-input v-model="sourceForm.password" type="password" show-password />
          </el-form-item>
        </template>
        <el-form-item v-if="sourceForm.kind === 'http'" label="鉴权">
          <el-select v-model="sourceForm.auth_mode" style="width: 100%">
            <el-option label="无" value="none" />
            <el-option label="Bearer token" value="bearer" />
            <el-option label="自定义请求头" value="header" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="sourceForm.kind === 'http' && sourceForm.auth_mode === 'bearer'" label="Token">
          <el-input v-model="sourceForm.token" type="password" show-password placeholder="登录后拿到的会话 token" />
        </el-form-item>
        <template v-if="sourceForm.kind === 'http' && sourceForm.auth_mode === 'header'">
          <el-form-item label="请求头名">
            <el-input v-model="sourceForm.header_name" placeholder="X-Api-Key" />
          </el-form-item>
          <el-form-item label="请求头值">
            <el-input v-model="sourceForm.header_value" type="password" show-password />
          </el-form-item>
        </template>
        <el-form-item v-if="sourceForm.kind !== 'http'" label="用法">
          <span class="muted">不登记动作，AI 用 sap_db_query 直接查（只读）</span>
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="sourceForm.description" type="textarea" :rows="2" placeholder="给 AI 看的口径说明，例如：降雨场次走这里，湖南用 MySQL" />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="sourceForm.enabled" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="sourceDialog = false">取消</el-button>
        <el-button type="primary" :loading="sourceSaving" @click="saveSource">保存</el-button>
      </template>
    </el-dialog>

    <!-- 数据动作编辑 -->
    <el-dialog v-model="endpointDialog" :title="endpointForm.endpoint_id ? '编辑数据动作' : '新增数据动作'" width="600px">
      <el-form :model="endpointForm" label-width="96px">
        <el-form-item label="动作名" required>
          <el-input v-model="endpointForm.name" placeholder="例如：skby2_fetch_events" />
        </el-form-item>
        <el-form-item label="方法">
          <el-radio-group v-model="endpointForm.method">
            <el-radio-button value="GET">GET</el-radio-button>
            <el-radio-button value="POST">POST</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="路径" required>
          <el-input v-model="endpointForm.path" placeholder="/api/skby/calc_unit/{unitcd}/fetch-events" />
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="endpointForm.summary" placeholder="给 AI 看的一句话说明" />
        </el-form-item>
        <el-form-item label="结果提示">
          <el-input v-model="endpointForm.result_hint" placeholder="例如：返回 events 列表（需登录 token）" />
        </el-form-item>
        <el-form-item label="参数说明">
          <el-input v-model="endpointParamsText" type="textarea" :rows="8" class="mono" />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="endpointForm.enabled" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="endpointDialog = false">取消</el-button>
        <el-button type="primary" :loading="endpointSaving" @click="saveEndpoint">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.source-meta {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
  font-size: var(--sap-font-xs);
  margin-bottom: var(--sap-gap);
}

.source-desc {
  font-size: var(--sap-font-sm);
  line-height: 1.6;
  margin-bottom: var(--sap-gap);
}

.test-result {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
  font-size: var(--sap-font-sm);
  margin-bottom: var(--sap-gap);
}

.test-result__pre {
  margin: 0;
  padding: var(--sap-pad);
  max-height: 320px;
  overflow: auto;
  background: var(--sap-bg-inset);
  border-radius: var(--sap-radius);
  font-size: var(--sap-font-xs);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
