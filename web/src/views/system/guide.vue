<script setup>
// 接入指引：无需登录就能看。
// 左边给 AI 客户端（精确命令，可复制），右边给人（概念与流程）。
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../api.js';
import { copyText } from '../../ids.js';

const guide = ref(null);
const loading = ref(false);
const error = ref('');
const tab = ref('client');

async function load() {
  loading.value = true;
  error.value = '';
  try {
    guide.value = await api.getGuide();
  } catch (err) {
    error.value = errorMessage(err, '加载指引失败');
  } finally {
    loading.value = false;
  }
}

const serverUrl = computed(() => guide.value?.client?.server?.url || '');

async function copy(text, label) {
  const ok = await copyText(text);
  if (ok) ElMessage.success(`已复制${label}`);
  else ElMessage.error('复制失败');
}

onMounted(load);
</script>

<template>
  <div class="page guide-page">
    <div class="page-header">
      <div>
        <h2 class="page-title">接入指引</h2>
        <div class="page-subtitle">
          {{ guide?.tagline || '让项目像一棵树生长' }} · 版本 {{ guide?.version || '—' }}
        </div>
      </div>
      <el-button @click="load" :loading="loading">刷新</el-button>
    </div>

    <el-alert v-if="error" type="error" :closable="false" show-icon :title="error" style="margin-bottom: 12px" />

    <div v-loading="loading">
      <el-tabs v-model="tab">
        <!-- 给 AI 客户端 -->
        <el-tab-pane label="给 AI 客户端（MCP 接入）" name="client">
          <div v-if="guide" class="block">
            <h3>{{ guide.client.title }}</h3>
            <p class="muted">{{ guide.client.summary }}</p>

            <div class="panel">
              <div class="panel__head">
                <span class="panel__title">MCP 端点</span>
                <el-button size="small" text @click="copy(serverUrl, '地址')">复制地址</el-button>
              </div>
              <pre class="code">{{ serverUrl }}</pre>
              <p class="muted">{{ guide.client.server.note }}</p>
            </div>

            <div class="panel">
              <div class="panel__head"><span class="panel__title">请求头</span></div>
              <div v-for="(v, k) in guide.client.server.headers" :key="k" class="kv">
                <code>{{ k }}</code>
                <span class="muted">{{ v }}</span>
              </div>
            </div>

            <div v-if="guide.client.token" class="panel">
              <div class="panel__head">
                <span class="panel__title">{{ guide.client.token.title }}</span>
              </div>
              <ol class="steps">
                <li v-for="(s, i) in guide.client.token.steps" :key="i">{{ s }}</li>
              </ol>
              <p class="muted">{{ guide.client.token.storage }}</p>
              <p class="muted">{{ guide.client.token.note }}</p>
            </div>

            <div class="panel">
              <div class="panel__head"><span class="panel__title">各客户端怎么配</span></div>
              <el-table :data="guide.client.clients" size="small">
                <el-table-column prop="name" label="客户端" width="160" />
                <el-table-column prop="config" label="配置方法" min-width="400" />
              </el-table>
            </div>

            <el-alert type="success" :closable="false" show-icon>
              <template #title>接完先验证</template>
              {{ guide.client.first_step }}
            </el-alert>
          </div>
        </el-tab-pane>

        <!-- 给人 -->
        <el-tab-pane label="给人（这是什么、怎么用）" name="human">
          <div v-if="guide" class="block">
            <h3>{{ guide.human.title }}</h3>
            <div class="panel">
              <div class="panel__head"><span class="panel__title">这是什么</span></div>
              <p>{{ guide.human.what }}</p>
              <p class="muted">{{ guide.human.why }}</p>
            </div>

            <div class="panel">
              <div class="panel__head"><span class="panel__title">核心流程</span></div>
              <el-steps :active="guide.human.core_flow.length" finish-status="success" direction="vertical">
                <el-step v-for="(s, i) in guide.human.core_flow" :key="i" :title="s" />
              </el-steps>
            </div>

            <el-alert type="warning" :closable="false" show-icon>
              <template #title>AI 的边界</template>
              {{ guide.human.ai_rule }}
            </el-alert>

            <div class="panel">
              <div class="panel__head"><span class="panel__title">记忆 9 层</span></div>
              <el-table :data="guide.human.memory_layers" size="small">
                <el-table-column prop="layer" label="层" width="60" />
                <el-table-column prop="name" label="名称" width="140" />
                <el-table-column prop="what" label="放什么" min-width="300" />
              </el-table>
            </div>

            <div class="panel">
              <div class="panel__head"><span class="panel__title">任务处理四步</span></div>
              <el-steps :active="4" finish-status="success">
                <el-step v-for="s in guide.human.task_flow" :key="s.step" :title="s.name" :description="s.detail" />
              </el-steps>
            </div>
          </div>
        </el-tab-pane>

        <!-- 工具清单 -->
        <el-tab-pane label="有哪些工具" name="tools">
          <div v-if="guide" class="block">
            <div class="panel">
              <div class="panel__head">
                <span class="panel__title">{{ guide.tools.title }}</span>
                <span class="muted">共 {{ guide.tools.total }} 个 · 其中 {{ guide.tools.write_count }} 个写操作</span>
              </div>
              <p class="muted">{{ guide.tools.note }}</p>
            </div>

            <div v-for="g in guide.tools.groups" :key="g.group" class="panel">
              <div class="panel__head">
                <span class="panel__title">{{ g.group }}</span>
                <span class="muted">{{ g.tools.length }} 个</span>
              </div>
              <el-table :data="g.tools" size="small">
                <el-table-column prop="name" label="工具" width="260">
                  <template #default="{ row }">
                    <code class="mono">{{ row.name }}</code>
                  </template>
                </el-table-column>
                <el-table-column prop="write" label="写" width="60" align="center">
                  <template #default="{ row }">
                    <el-tag v-if="row.write" size="small" type="warning" effect="plain">写</el-tag>
                    <span v-else class="muted">读</span>
                  </template>
                </el-table-column>
                <el-table-column prop="summary" label="用途" min-width="320" />
              </el-table>
            </div>
          </div>
        </el-tab-pane>

        <!-- 安全说明 -->
        <el-tab-pane label="安全说明" name="security">
          <div v-if="guide" class="block">
            <el-alert type="info" :closable="false" show-icon>
              <template #title>这个页面不返回敏感信息</template>
              {{ guide.security.note }}
            </el-alert>
            <div class="panel" style="margin-top: 12px">
              <div class="panel__head"><span class="panel__title">凭据放哪</span></div>
              <p>{{ guide.security.token_location }}</p>
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
  </div>
</template>

<style scoped>
.guide-page {
  max-width: 1100px;
}

.block {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}

.panel {
  background: var(--sap-bg-card);
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius);
  padding: var(--sap-pad);
}

.panel__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.panel__title {
  font-weight: 600;
}

.code {
  background: var(--sap-bg-inset);
  padding: 12px;
  border-radius: var(--sap-radius-sm);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--sap-font-sm);
  overflow-x: auto;
  white-space: pre;
}

.kv {
  display: flex;
  gap: 12px;
  padding: 4px 0;
  font-size: var(--sap-font-sm);
}

.kv code {
  min-width: 160px;
  color: var(--sap-text-2);
}

.tool-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tool-tag {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.steps {
  margin: 8px 0;
  padding-left: 20px;
  line-height: 1.8;
  font-size: var(--sap-font-sm);
}
</style>
