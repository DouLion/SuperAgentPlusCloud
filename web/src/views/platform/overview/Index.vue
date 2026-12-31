<script setup>
// 平台总览：项目清单。按「公司项目 / 自己的项目 / 其他人的项目」分组，
// 支持就地新建（个人研究性项目不必等高权限）、切公开/不公开、废弃与删除。
// 项目数量是「全量配置项」量级（几十条，恒定很少），因此不分页。
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import PageShell from '../../../components/PageShell.vue';
import { formatTime } from '../../../status.js';

const STATUS_TEXT = { active: '进行中', paused: '已暂停', archived: '已废弃' };
/** 状态只留一个圆点加墨色文字：三种状态一个色相，不做成三块彩色标签。 */
const STATUS_CLASS = { active: 'is-running', paused: 'is-paused', archived: 'is-archived' };

const router = useRouter();
const projects = ref([]);
const loading = ref(false);
const group = ref('all');
const showArchived = ref(false);

const dialogVisible = ref(false);
const saving = ref(false);
const formError = ref('');
const form = reactive({
  name: '',
  purpose: '',
  owner_kind: 'personal',
  visibility: 'public',
});

/** 归一项目：缺省字段给默认值，避免旧数据没有 visibility / owner_kind 时分组掉空。 */
function normalize(project) {
  return {
    ...project,
    owner_kind: project.owner_kind || 'personal',
    visibility: project.visibility || 'public',
    status: project.status || 'active',
  };
}

async function load() {
  loading.value = true;
  try {
    projects.value = ((await api.listProjects()) || []).map(normalize);
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载项目失败'));
  } finally {
    loading.value = false;
  }
}

/** 已废弃的项目默认不显示，避免占满清单；需要时勾选「显示已废弃」。 */
const visible = computed(() => (
  showArchived.value ? projects.value : projects.value.filter((p) => p.status !== 'archived')
));

const groups = computed(() => {
  const list = visible.value;
  return {
    all: list,
    company: list.filter((p) => p.owner_kind === 'company'),
    mine: list.filter((p) => p.owner_kind !== 'company' && p.is_member),
    others: list.filter((p) => p.owner_kind !== 'company' && !p.is_member),
  };
});

const shown = computed(() => groups.value[group.value] || []);

/** 进入项目侧：先落项目总览。 */
function openProject(project) {
  router.push({ name: 'dashboard', query: { project_id: project.project_id } });
}

function openCreate() {
  form.name = '';
  form.purpose = '';
  form.owner_kind = 'personal';
  form.visibility = 'public';
  formError.value = '';
  dialogVisible.value = true;
}

async function submitCreate() {
  const name = form.name.trim();
  if (!name) {
    formError.value = '请填写项目名称';
    return;
  }
  saving.value = true;
  try {
    const created = await api.createProject({
      name,
      purpose: form.purpose.trim() || null,
      owner_kind: form.owner_kind,
      visibility: form.visibility,
    });
    dialogVisible.value = false;
    ElMessage.success(`项目已创建：${created?.name || name}`);
    await load();
    if (created?.project_id) openProject(created);
  } catch (err) {
    formError.value = errorMessage(err, '创建项目失败');
  } finally {
    saving.value = false;
  }
}

async function toggleVisibility(project) {
  const next = project.visibility === 'private' ? 'public' : 'private';
  try {
    await api.updateProject(project.project_id, { visibility: next });
    ElMessage.success(next === 'private' ? '已设为不公开，只有项目成员能看到' : '已设为公开');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '修改可见性失败'));
  }
}

async function setState(project, status) {
  const label = status === 'archived' ? '废弃' : '恢复';
  try {
    await ElMessageBox.confirm(
      status === 'archived'
        ? `废弃「${project.name}」后，它会从项目清单里隐藏，随时可以恢复。`
        : `恢复「${project.name}」，它会重新出现在项目清单里。`,
      `${label}项目`,
      { confirmButtonText: label, cancelButtonText: '取消', type: 'warning' },
    );
  } catch {
    return;
  }
  try {
    await api.updateProject(project.project_id, { status });
    ElMessage.success(`已${label}`);
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, `${label}失败`));
  }
}

/** 把项目里的记录数说成人话，空则返回空串。 */
function describeCounts(counts) {
  return [
    ['requirements', '需求'],
    ['tasks', '任务'],
    ['trunk_items', '主干条目'],
    ['decisions', '决定'],
    ['assessments', '评估'],
  ]
    .filter(([key]) => Number(counts?.[key] ?? 0) > 0)
    .map(([key, label]) => `${label} ${counts[key]} 条`)
    .join('、');
}

/** 项目里还有内容时的第二道确认：回填项目名称才会真的删。 */
async function removeProjectWithContent(project, err) {
  const summary = describeCounts(err?.payload?.counts) || '需求、任务或主干条目';
  try {
    await ElMessageBox.prompt(
      `「${project.name}」里还有：${summary}。\n`
        + '这些记录会连同它们的决定、评估与评审一起删除，不可恢复。\n'
        + '请输入项目名称确认。',
      '连带删除项目内容',
      {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        inputPlaceholder: project.name,
        inputValidator: (value) => value === project.name || '名称不一致，请重新输入',
        type: 'error',
      },
    );
  } catch {
    return;
  }
  try {
    await api.deleteProject(project.project_id, { force: '1', confirm: project.name });
    ElMessage.success('项目及其中内容已删除');
    await load();
  } catch (error) {
    ElMessage.error(errorMessage(error, '删除失败'));
  }
}

async function removeProject(project) {
  try {
    await ElMessageBox.confirm(
      `删除「${project.name}」不可恢复。`
        + '如果项目里还有需求、任务或主干条目，下一步需要回填项目名称确认连带删除。',
      '删除项目',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'error' },
    );
  } catch {
    return;
  }
  try {
    await api.deleteProject(project.project_id);
    ElMessage.success('项目已删除');
    await load();
  } catch (err) {
    if (err.code !== 'PROJECT_NOT_EMPTY') {
      ElMessage.error(errorMessage(err, '删除失败'));
      return;
    }
    await removeProjectWithContent(project, err);
  }
}

onMounted(load);
</script>

<template>
  <PageShell title="项目清单" subtitle="公司项目、自己的项目和其他人的项目" v-loading="loading">
    <template #actions>
      <el-button type="primary" size="small" @click="openCreate">新建项目</el-button>
      <el-button size="small" @click="load">刷新</el-button>
    </template>

    <div class="project-filter">
      <el-radio-group v-model="group" size="small">
        <el-radio-button value="all">全部（{{ groups.all.length }}）</el-radio-button>
        <el-radio-button value="company">公司项目（{{ groups.company.length }}）</el-radio-button>
        <el-radio-button value="mine">我的项目（{{ groups.mine.length }}）</el-radio-button>
        <el-radio-button value="others">其他人的项目（{{ groups.others.length }}）</el-radio-button>
      </el-radio-group>
      <el-checkbox v-model="showArchived" size="small">显示已废弃</el-checkbox>
    </div>

    <div v-if="shown.length === 0 && !loading" class="project-empty">
      {{ group === 'others' ? '暂时没有其他人的项目。' : '这里还没有项目，点右上角「新建项目」开始。' }}
    </div>

    <div v-else class="project-list">
      <article
        v-for="project in shown"
        :key="project.project_id"
        class="project-card"
        :class="{ 'is-archived': project.status === 'archived' }"
        @click="openProject(project)"
      >
        <div class="project-card__head">
          <h3 class="project-card__title">
            <router-link
              class="project-card__name"
              :to="{ name: 'dashboard', query: { project_id: project.project_id } }"
              @click.stop
            >
              {{ project.name }}
            </router-link>
          </h3>
          <span class="project-card__status" :class="STATUS_CLASS[project.status]">
            {{ STATUS_TEXT[project.status] }}
          </span>
          <span v-if="project.owner_kind === 'company'" class="project-card__flag">公司项目</span>
          <span class="project-card__flag">
            {{ project.visibility === 'private' ? '不公开' : '公开' }}
          </span>
        </div>

        <p class="project-card__purpose">{{ project.purpose || '暂无用途说明' }}</p>

        <div class="project-card__foot">
          <span class="project-card__date">创建于 {{ formatTime(project.created_at) }}</span>
          <span v-if="!project.is_owner && project.visibility === 'private'" class="project-card__hint">
            仅成员可见
          </span>
          <div v-if="project.is_owner" class="project-card__ops" @click.stop>
            <el-button link size="small" @click="toggleVisibility(project)">
              {{ project.visibility === 'private' ? '设为公开' : '设为不公开' }}
            </el-button>
            <el-button
              v-if="project.status === 'archived'"
              link
              size="small"
              @click="setState(project, 'active')"
            >
              恢复
            </el-button>
            <el-button v-else link size="small" @click="setState(project, 'archived')">
              废弃
            </el-button>
            <el-button link size="small" type="danger" @click="removeProject(project)">
              删除
            </el-button>
          </div>
        </div>
      </article>
    </div>

    <el-dialog v-model="dialogVisible" title="新建项目" width="520px">
      <el-form label-width="72px">
        <el-form-item label="项目名称" required>
          <el-input v-model="form.name" placeholder="例如：rainfall-2027 研究" />
        </el-form-item>
        <el-form-item label="用途">
          <el-input
            v-model="form.purpose"
            type="textarea"
            :rows="3"
            placeholder="这个项目要做什么，一句话就够"
          />
        </el-form-item>
        <el-form-item label="归属">
          <el-radio-group v-model="form.owner_kind">
            <el-radio value="personal">个人项目</el-radio>
            <el-radio value="company">公司项目</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="可见性">
          <el-radio-group v-model="form.visibility">
            <el-radio value="public">公开（所有人可见）</el-radio>
            <el-radio value="private">不公开（仅项目成员可见）</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <p v-if="formError" class="project-dialog__error">{{ formError }}</p>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>
  </PageShell>
</template>

<style scoped>
.project-filter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sap-gap);
  flex-wrap: wrap;
}

.project-list {
  display: grid;
  /* min() 兜住窄窗口：轨道不会比容器还宽，小屏自动退成单列 */
  grid-template-columns: repeat(auto-fill, minmax(min(440px, 100%), 1fr));
  gap: var(--sap-gap);
}

.project-empty {
  padding: var(--sap-pad-lg);
  text-align: center;
  color: var(--sap-muted);
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
}

.project-card {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  /* 常驻 1px 透明边：悬停只换颜色，卡片不会因此晃 1px */
  border: 1px solid transparent;
  padding: 12px var(--sap-pad);
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease,
    transform 0.15s ease;
}

/* 悬停要让卡片明显离开页面底色：--sap-bg-hover 与页面底色只差 1.006:1，
   用了会整块糊进背景里，所以换深一档，再给一圈细边 + 浮起阴影 + 轻微上浮。 */
.project-card:hover,
.project-card:focus-within {
  background: var(--sap-bg-soft);
  border-color: var(--sap-border);
  box-shadow: var(--sap-shadow-float);
  transform: translateY(-1px);
}

@media (prefers-reduced-motion: reduce) {
  .project-card {
    transition: none;
  }

  .project-card:hover,
  .project-card:focus-within {
    transform: none;
  }
}

.project-card.is-archived {
  opacity: 0.6;
}

.project-card__head {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  min-width: 0;
}

.project-card__title {
  margin: 0;
  min-width: 0;
  font-size: inherit;
  font-weight: inherit;
}

.project-card__name {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--sap-font-lg);
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--sap-text);
  text-decoration: none;
}

.project-card__name:hover {
  color: var(--sap-primary);
}

.project-card__status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  font-size: var(--sap-font-xs);
  color: var(--sap-text-2);
  white-space: nowrap;
}

.project-card__status::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--sap-text-4);
}

.project-card__status.is-running::before {
  background: var(--sap-success);
}

.project-card__status.is-paused::before {
  background: var(--sap-warning);
}

.project-card__flag {
  flex: none;
  padding: 0 6px;
  border-radius: var(--sap-radius-sm);
  background: var(--sap-bg-soft);
  color: var(--sap-text-2);
  font-size: var(--sap-font-xs);
  line-height: 1.5;
  white-space: nowrap;
}

.project-card__date {
  flex: none;
  font-size: var(--sap-font-xs);
  color: var(--sap-text-2);
  white-space: nowrap;
}

.project-card__purpose {
  margin: 0;
  font-size: var(--sap-font-sm);
  line-height: 1.5;
  color: var(--sap-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.project-card__foot {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  min-height: 20px;
}

.project-card__ops {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

.project-card__hint {
  font-size: var(--sap-font-xs);
  color: var(--sap-text-2);
}

.project-dialog__error {
  margin: 0;
  font-size: var(--sap-font-sm);
  color: var(--sap-danger);
}
</style>
