<script setup>
// 平台总览：项目卡片。点击卡片带 project_id 进入项目侧。
// 指标（deadline / 未完成需求 / 参与人数 / 最近活跃）需要后端聚合接口，先留位。
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import PageShell from '../../../components/PageShell.vue';
import { formatTime } from '../../../status.js';

const router = useRouter();
const projects = ref([]);
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    projects.value = await api.listProjects();
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载项目失败'));
  } finally {
    loading.value = false;
  }
}

/** 进入项目侧：先落项目总览。 */
function openProject(project) {
  router.push({ name: 'dashboard', query: { project_id: project.project_id } });
}

onMounted(load);
</script>

<template>
  <PageShell title="项目清单" subtitle="正在推进的项目" v-loading="loading">
    <template #actions>
      <el-button size="small" @click="load">刷新</el-button>
    </template>

    <div v-if="projects.length === 0 && !loading" class="platform-overview__empty">
      还没有项目。先到「项目列表」创建一个。
    </div>

    <div v-else class="platform-overview__grid">
      <article
        v-for="project in projects"
        :key="project.project_id"
        class="project-card"
        @click="openProject(project)"
      >
        <header class="project-card__head">
          <h3 class="project-card__name">{{ project.name }}</h3>
          <el-tag size="small" effect="plain" :type="project.status === 'active' ? 'success' : 'info'">
            {{ project.status }}
          </el-tag>
        </header>

        <p class="project-card__purpose">{{ project.purpose || '暂无用途说明' }}</p>

        <dl class="project-card__facts">
          <div class="project-card__fact">
            <dt>截止时间</dt>
            <dd>待设置</dd>
          </div>
          <div class="project-card__fact">
            <dt>未完成需求</dt>
            <dd>待统计</dd>
          </div>
          <div class="project-card__fact">
            <dt>参与人数</dt>
            <dd>待统计</dd>
          </div>
          <div class="project-card__fact">
            <dt>最近活跃</dt>
            <dd>待统计</dd>
          </div>
        </dl>

        <footer class="project-card__foot">
          创建于 {{ formatTime(project.created_at) }}
        </footer>
      </article>
    </div>
  </PageShell>
</template>

<style scoped>
.platform-overview__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: var(--sap-gap);
}

.platform-overview__empty {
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
  padding: var(--sap-pad);
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
  cursor: pointer;
  transition: background 0.15s ease;
}

.project-card:hover {
  background: var(--sap-bg-hover);
}

.project-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--sap-gap);
}

.project-card__name {
  margin: 0;
  font-size: var(--sap-font-lg);
  font-weight: 600;
  color: var(--sap-text);
}

.project-card__purpose {
  margin: 0;
  font-size: var(--sap-font-sm);
  line-height: 1.5;
  color: var(--sap-text-secondary);
}

.project-card__facts {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--sap-gap);
  margin: 0;
}

.project-card__fact dt {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

.project-card__fact dd {
  margin: 2px 0 0;
  font-size: var(--sap-font-md);
  color: var(--sap-text);
}

.project-card__foot {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}
</style>
