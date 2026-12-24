<script setup>
// 成员管理：分页查询 + 过滤 + 发码/换码/撤销/停用。一人一码，长期有效。
// 权限说明：码只回答「你是谁」；能不能做某事看项目内角色（项目「团队」页配置）。
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage, getToken, setToken } from '../../../api.js';
import { formatTime } from '../../../status.js';
import IdText from '../../../components/IdText.vue';

const loading = ref(false);
const error = ref('');
const rows = ref([]);
const busyId = ref('');
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);

const filters = reactive({
  keyword: '',
  status: '',
  type: '',
  role: '',
  credential: '',
});

const ROLES = [
  { value: 'owner', label: '负责人' },
  { value: 'direction', label: '方向负责人' },
  { value: 'reviewer', label: '评审人' },
  { value: 'contributor', label: '贡献者' },
  { value: 'publisher', label: '发布' },
  { value: 'observer', label: '观察者' },
];
const ROLE_TEXT = Object.fromEntries(ROLES.map((one) => [one.value, one.label]));

const showCode = ref(false);
const codeText = ref('');
const codeActor = ref('');

const showCreate = ref(false);
const createForm = reactive({ display_name: '', username: '', password: '', type: 'human' });

// 编辑成员：姓名可改，账号唯一
const showEdit = ref(false);
const editSaving = ref(false);
const editForm = reactive({ actor_id: '', display_name: '', username: '', org: '' });

/** 当前登录者是不是管理员：只有管理员能看完整授权码 */
const isAdmin = computed(() => Boolean(identity.value?.is_admin));
const identity = ref(null);

try {
  identity.value = JSON.parse(localStorage.getItem('sap.identity') || 'null');
} catch {
  identity.value = null;
}

/** 授权码脱敏：非管理员只看首尾各 4 位，中间用 *** */
function maskCredential(value) {
  const text = String(value || '');
  if (!text) return '';
  if (isAdmin.value) return text;
  if (text.length <= 12) return `${text.slice(0, 2)}***`;
  return `${text.slice(0, 4)}***${text.slice(-4)}`;
}

async function copyCredential(value) {
  try {
    await navigator.clipboard.writeText(String(value || ''));
    ElMessage.success('已复制授权码');
  } catch {
    ElMessage.error('复制失败，请手动选择');
  }
}

function openEdit(row) {
  editForm.actor_id = row.actor_id;
  editForm.display_name = row.display_name || '';
  editForm.username = row.username || '';
  editForm.org = row.org || '';
  showEdit.value = true;
}

async function saveEdit() {
  if (!editForm.display_name.trim()) {
    ElMessage.warning('请填写姓名');
    return;
  }
  editSaving.value = true;
  try {
    await api.updateActor(editForm.actor_id, {
      display_name: editForm.display_name.trim(),
      username: editForm.username.trim() || null,
      org: editForm.org.trim() || null,
    });
    ElMessage.success('已保存');
    showEdit.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存失败'));
  } finally {
    editSaving.value = false;
  }
}

const hasFilter = computed(() =>
  Object.values(filters).some((value) => String(value ?? '').trim() !== ''),
);

function typeText(type) {
  return { human: '人', agent: 'Agent', service: '服务' }[type] || type;
}

function roleText(roles) {
  if (!roles || !roles.length) return '无角色';
  return roles.map((role) => ROLE_TEXT[role] || role).join(' / ');
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await api.listMembers({
      page: page.value,
      page_size: pageSize.value,
      keyword: filters.keyword || undefined,
      status: filters.status || undefined,
      type: filters.type || undefined,
      role: filters.role || undefined,
      credential: filters.credential || undefined,
    });
    rows.value = data.items ?? [];
    total.value = data.total ?? 0;
  } catch (err) {
    error.value = errorMessage(err, '加载成员失败');
  } finally {
    loading.value = false;
  }
}

function search() {
  page.value = 1;
  load();
}

function resetFilters() {
  filters.keyword = '';
  filters.status = '';
  filters.type = '';
  filters.role = '';
  filters.credential = '';
  search();
}

async function createMember() {
  if (!createForm.display_name.trim()) {
    ElMessage.warning('请填写姓名');
    return;
  }
  busyId.value = 'create';
  try {
    const actor = await api.createActor({
      type: createForm.type,
      display_name: createForm.display_name.trim(),
      username: createForm.username.trim() || undefined,
      password: createForm.password.trim() || undefined,
    });
    ElMessage.success('成员已创建，接着发授权码');
    createForm.display_name = '';
    createForm.username = '';
    createForm.password = '';
    showCreate.value = false;
    await load();
    await issue(actor.actor_id, actor.display_name);
  } catch (err) {
    error.value = errorMessage(err, '创建成员失败');
  } finally {
    busyId.value = '';
  }
}

async function issue(actorId, displayName) {
  busyId.value = actorId;
  try {
    const result = await api.issueCredential(actorId, { label: '授权码' });
    codeActor.value = displayName || actorId;
    codeText.value = result.token;
    showCode.value = true;
    await load();
  } catch (err) {
    error.value = errorMessage(err, '发码失败');
  } finally {
    busyId.value = '';
  }
}

async function rotate(row) {
  try {
    await ElMessageBox.confirm(
      `换码后 ${row.display_name} 手上的旧码立即失效，需要重新发卡。确认？`,
      '换码',
      { type: 'warning' },
    );
  } catch {
    return;
  }
  busyId.value = row.actor_id;
  try {
    const result = await api.rotateCredential(row.actor_id, { label: '轮换后' });
    codeActor.value = row.display_name;
    codeText.value = result.token;
    showCode.value = true;
    ElMessage.success(`旧码已失效（${result.revoked.length} 个）`);
    await load();
  } catch (err) {
    error.value = errorMessage(err, '换码失败');
  } finally {
    busyId.value = '';
  }
}

// ── 批量发码 / 批量换码 ──────────────────────────────────────────────
const showBulk = ref(false);
const bulkTitle = ref('');
const bulkRows = ref([]);
const bulkBusy = ref(false);

/** 复制批量结果：一行一个「姓名 账号 授权码」 */
async function copyBulk() {
  const text = bulkRows.value
    .map((one) => `${one.display_name}\t${one.username || '-'}\t${one.token}`)
    .join('\n');
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success(`已复制 ${bulkRows.value.length} 条`);
  } catch {
    ElMessage.error('复制失败，请手动选择');
  }
}

/**
 * 一键发码：给所有没有有效授权码的成员发码。
 * 一次只处理当前页，避免一次签发出上百个码。
 */
async function issueAll() {
  const targets = rows.value.filter((row) => !row.credential && row.status === 'active');
  if (!targets.length) {
    ElMessage.info('当前页没有需要发码的成员');
    return;
  }
  try {
    await ElMessageBox.confirm(
      `给当前页 ${targets.length} 位没有授权码的成员发码？码只显示一次，请立刻保存。`,
      '一键发码',
      { type: 'warning' },
    );
  } catch {
    return;
  }
  bulkBusy.value = true;
  const results = [];
  for (const row of targets) {
    try {
      const result = await api.issueCredential(row.actor_id, { label: '批量发码' });
      results.push({ display_name: row.display_name, username: row.username, token: result.token });
    } catch {
      // 单个失败不中断，最后一起看结果
    }
  }
  bulkBusy.value = false;
  bulkTitle.value = `已发码 ${results.length} / ${targets.length}`;
  bulkRows.value = results;
  showBulk.value = true;
  await load();
}

/** 一键换码：给当前页所有有码的成员换码，旧码立即失效。 */
async function rotateAll() {
  const targets = rows.value.filter((row) => row.credential && row.status === 'active');
  if (!targets.length) {
    ElMessage.info('当前页没有可换码的成员');
    return;
  }
  try {
    await ElMessageBox.confirm(
      `给当前页 ${targets.length} 位成员换码？他们的旧码会立即失效，需要重新发卡。`,
      '一键换码',
      { type: 'warning' },
    );
  } catch {
    return;
  }
  bulkBusy.value = true;
  const results = [];
  for (const row of targets) {
    try {
      const result = await api.rotateCredential(row.actor_id, { label: '批量换码' });
      results.push({ display_name: row.display_name, username: row.username, token: result.token });
    } catch {
      // 单个失败不中断
    }
  }
  bulkBusy.value = false;
  bulkTitle.value = `已换码 ${results.length} / ${targets.length}`;
  bulkRows.value = results;
  showBulk.value = true;
  await load();
}

async function revoke(row) {
  if (!row.credential) {
    ElMessage.info('该成员当前没有有效码');
    return;
  }
  try {
    await ElMessageBox.confirm(`撤销 ${row.display_name} 当前授权码？`, '撤销', { type: 'warning' });
  } catch {
    return;
  }
  busyId.value = row.actor_id;
  try {
    await api.revokeCredential(row.credential.credential_id, {});
    ElMessage.success('已撤销');
    await load();
  } catch (err) {
    error.value = errorMessage(err, '撤销失败');
  } finally {
    busyId.value = '';
  }
}

async function toggleStatus(row) {
  busyId.value = row.actor_id;
  try {
    if (row.status === 'active') {
      await api.disableActor(row.actor_id, {});
      ElMessage.success('已停用');
    } else {
      await api.enableActor(row.actor_id, {});
      ElMessage.success('已启用');
    }
    await load();
  } catch (err) {
    error.value = errorMessage(err, '状态变更失败');
  } finally {
    busyId.value = '';
  }
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText(codeText.value);
    ElMessage.success('已复制');
  } catch {
    ElMessage.warning('复制失败，请手动选择');
  }
}

function logout() {
  setToken('');
  localStorage.removeItem('sap.identity');
  ElMessage.success('已退出');
  window.location.reload();
}

onMounted(load);
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">成员管理</h2>
        <div class="page-subtitle">一人一码，长期有效；换码后旧码立即失效。权限看项目内角色，不写进码里。</div>
      </div>
      <div class="head-actions">
        <el-button size="small" @click="load">刷新</el-button>
        <el-button size="small" :loading="bulkBusy" @click="issueAll">一键发码</el-button>
        <el-button size="small" :loading="bulkBusy" @click="rotateAll">一键换码</el-button>
        <el-button size="small" type="primary" @click="showCreate = true">添加成员</el-button>
        <el-button v-if="getToken()" size="small" text @click="logout">退出</el-button>
      </div>
    </div>

    <el-alert v-if="error" type="error" show-icon :closable="false" :title="error" class="error-alert" />
    <el-alert
      v-if="!getToken()"
      type="warning"
      show-icon
      :closable="false"
      title="当前未登录：发码、换码、停用会被拒绝。请先登录。"
      class="error-alert"
    />

    <div class="panel">
      <div class="filters">
        <el-input
          v-model="filters.keyword"
          placeholder="搜索姓名 / 账号 / ID"
          style="width: 200px"
          clearable
          size="small"
          @keyup.enter="search"
          @clear="search"
        />
        <el-select v-model="filters.status" placeholder="状态" clearable size="small" style="width: 110px" @change="search">
          <el-option label="正常" value="active" />
          <el-option label="停用" value="disabled" />
        </el-select>
        <el-select v-model="filters.type" placeholder="类型" clearable size="small" style="width: 110px" @change="search">
          <el-option label="人" value="human" />
          <el-option label="Agent" value="agent" />
          <el-option label="服务" value="service" />
        </el-select>
        <el-select v-model="filters.role" placeholder="角色" clearable size="small" style="width: 130px" @change="search">
          <el-option v-for="one in ROLES" :key="one.value" :label="one.label" :value="one.value" />
        </el-select>
        <el-select v-model="filters.credential" placeholder="授权码" clearable size="small" style="width: 130px" @change="search">
          <el-option label="有有效码" value="active" />
          <el-option label="无有效码" value="none" />
        </el-select>
        <el-button size="small" type="primary" @click="search">查询</el-button>
        <el-button v-if="hasFilter" size="small" text @click="resetFilters">重置</el-button>
        <span class="muted">共 {{ total }} 人</span>
      </div>

      <el-table :data="rows" size="small" border>
        <el-table-column type="index" label="序号" width="56" />
        <el-table-column label="姓名" width="80" prop="display_name" show-overflow-tooltip />
        <el-table-column label="账号" width="110">
          <template #default="{ row }">{{ row.username || '—' }}</template>
        </el-table-column>
        <el-table-column label="组织" width="110">
          <template #default="{ row }">{{ row.org || '—' }}</template>
        </el-table-column>
        <el-table-column label="类型" width="70">
          <template #default="{ row }">{{ typeText(row.type) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="70">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'active' ? 'success' : 'info'" effect="plain">
              {{ row.status === 'active' ? '正常' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="授权码" width="300">
          <template #default="{ row }">
            <template v-if="row.credential">
              <span v-if="isAdmin" class="credential-full">
                <span class="mono">{{ row.credential.token_plain || row.credential.credential_id }}</span>
                <el-button
                  size="small"
                  text
                  type="primary"
                  @click="copyCredential(row.credential.token_plain || row.credential.credential_id)"
                >复制</el-button>
              </span>
              <span v-else class="mono">{{ maskCredential(row.credential.token_plain || row.credential.credential_id) }}</span>
            </template>
            <span v-else class="muted">未发码</span>
          </template>
        </el-table-column>
        <el-table-column label="最后使用" width="130">
          <template #default="{ row }">{{ formatTime(row.credential?.last_used_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="320" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
            <el-button size="small" text type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button size="small" text type="primary" :loading="busyId === row.actor_id" @click="issue(row.actor_id, row.display_name)">
              发码
            </el-button>
            <el-button size="small" text type="warning" :loading="busyId === row.actor_id" @click="rotate(row)">
              换码
            </el-button>
            <el-button size="small" text type="danger" :loading="busyId === row.actor_id" @click="revoke(row)">
              撤销
            </el-button>
            <el-button size="small" text :loading="busyId === row.actor_id" @click="toggleStatus(row)">
              {{ row.status === 'active' ? '停用' : '启用' }}
            </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div class="pager">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          background
          small
          @size-change="search"
          @current-change="load"
        />
      </div>
    </div>

    <el-dialog v-model="showCreate" title="添加成员" width="440px">
      <el-form label-width="80px" size="small">
        <el-form-item label="姓名" required>
          <el-input v-model="createForm.display_name" placeholder="成员姓名" />
        </el-form-item>
        <el-form-item label="账号">
          <el-input v-model="createForm.username" placeholder="登录账号，可留空" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input v-model="createForm.password" placeholder="登录密码，可留空" show-password />
        </el-form-item>
        <el-form-item label="类型">
          <el-select v-model="createForm.type" style="width: 100%">
            <el-option label="人" value="human" />
            <el-option label="Agent" value="agent" />
            <el-option label="服务" value="service" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button size="small" @click="showCreate = false">取消</el-button>
        <el-button size="small" type="primary" :loading="busyId === 'create'" @click="createMember">
          创建并发码
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showCode" title="授权码（只显示这一次）" width="520px">
      <el-alert type="warning" :closable="false" show-icon title="关闭后无法再查看，请立刻保存。" class="error-alert" />
      <div class="code-box">
        <div class="code-meta">成员：{{ codeActor }}</div>
        <div class="code-text">{{ codeText }}</div>
        <el-button size="small" type="primary" @click="copyCode">复制</el-button>
      </div>
      <template #footer>
        <el-button size="small" type="primary" @click="showCode = false">我已保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showEdit" title="编辑成员" width="420px">
      <el-form label-position="top" size="small">
        <el-form-item label="姓名">
          <el-input v-model="editForm.display_name" placeholder="如：张三" />
        </el-form-item>
        <el-form-item label="账号（唯一，可留空）">
          <el-input v-model="editForm.username" placeholder="登录账号，不能与别人重复" />
        </el-form-item>
        <el-form-item label="组织">
          <el-input v-model="editForm.org" placeholder="如：北京 / 河南分公司 / 湖南分公司" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button size="small" @click="showEdit = false">取消</el-button>
        <el-button size="small" type="primary" :loading="editSaving" @click="saveEdit">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showBulk" :title="bulkTitle" width="720px">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        title="授权码只显示这一次，关闭后无法再查看。请先复制保存。"
        class="error-alert"
      />
      <el-table :data="bulkRows" size="small" border max-height="420">
        <el-table-column label="姓名" width="100" prop="display_name" />
        <el-table-column label="账号" width="120">
          <template #default="{ row }">{{ row.username || '—' }}</template>
        </el-table-column>
        <el-table-column label="授权码" min-width="300">
          <template #default="{ row }"><span class="mono">{{ row.token }}</span></template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button size="small" @click="copyBulk">复制全部</el-button>
        <el-button size="small" type="primary" @click="showBulk = false">我已保存</el-button>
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
  align-items: center;
  gap: 8px;
}

/* 操作列按钮不换行，避免「疫情期间保持距离」式的两行排布 */
.row-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}

.credential-full {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
}

.mono {
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
}

.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.code-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.code-meta {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.code-text {
  font-family: Consolas, Monaco, monospace;
  font-size: 13px;
  word-break: break-all;
  background: var(--el-fill-color-light);
  padding: 10px;
  border-radius: 4px;
}
</style>
