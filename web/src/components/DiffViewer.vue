<script setup>
// P1 §6 Commit Patch 查看器：只读 pre 展示，等宽字体，可复制。
// 不做 diff 高亮（零新增依赖约束）；错误 / 截断 / 无 local_path 都要明确降级，不显示空白 diff 区。
import { computed } from 'vue';
import { ElMessage } from 'element-plus';
import { copyText } from '../ids.js';

const props = defineProps({
  // readCommitPatch 的返回：{ sha, subject, author, committed_at, stat, patch,
  //   truncated, patch_bytes, patch_total_bytes, binary_files, repository_name, resolved_by }
  patch: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
  errorCode: { type: String, default: '' },
  sha: { type: String, default: '' },
});

const emit = defineEmits(['retry', 'configure']);

/** 稳定错误码 → 中文提示；未知码透出服务端原文。 */
const ERROR_TEXT = {
  REPOSITORY_PATH_MISSING: '该仓库未配置本地路径（local_path），无法读取 diff。',
  REPOSITORY_PATH_INVALID: '仓库本地路径无效或不是 git 仓库，无法读取 diff。',
  REPOSITORY_NOT_FOUND: '提交引用的仓库不存在或不属于该项目。',
  REPOSITORY_AMBIGUOUS: '项目下有多个配置了本地路径的仓库，无法判定该提交属于哪个仓库。',
  COMMIT_REF_INVALID: 'commit 引用不是合法的哈希（需 7–40 位小写十六进制）。',
  COMMIT_NOT_FOUND: '该提交在仓库中不存在。',
  GIT_UNAVAILABLE: 'Center 找不到 git 命令，无法读取 diff。',
  GIT_TIMEOUT: '读取 diff 超时（10 秒），请重试。',
  GIT_COMMAND_FAILED: 'git 读取该提交失败。',
  NETWORK_ERROR: '无法连接 Center，结果待核对，请重试。',
};

const errorText = computed(() => ERROR_TEXT[props.errorCode] || props.error || '读取 diff 失败');

/** 只有「路径缺失 / 路径无效」才给出去配置仓库路径的入口。 */
const canConfigure = computed(
  () => props.errorCode === 'REPOSITORY_PATH_MISSING' || props.errorCode === 'REPOSITORY_PATH_INVALID',
);

const hasPatch = computed(() => Boolean(props.patch && props.patch.patch));

const truncatedText = computed(() => {
  const data = props.patch;
  if (!data || !data.truncated) return '';
  const shown = Math.round((data.patch_bytes || 0) / 1024);
  const total = Math.round((data.patch_total_bytes || 0) / 1024);
  return `diff 已截断：仅显示前 ${shown} KiB（上限 512 KiB，原文 ${total} KiB）`;
});

const binaryText = computed(() => {
  const files = props.patch?.binary_files || [];
  if (!files.length) return '';
  return `含 ${files.length} 个二进制文件，不展示内容：${files.map((file) => file.path).join('、')}`;
});

const resolvedText = computed(() => {
  const by = props.patch?.resolved_by;
  if (!by) return '';
  const map = {
    commit_ref: '按提交引用中的仓库 ID',
    external_fact: '按 git 提交事实',
    repo_match: '按提交引用里的仓库名',
    fallback_single_repo: '按项目下唯一配置本地路径的仓库',
  };
  return map[by] || by;
});

async function copyPatch() {
  const ok = await copyText(props.patch?.patch || '');
  if (ok) ElMessage.success('已复制 patch 全文');
  else ElMessage.error('复制失败');
}
</script>

<template>
  <div class="diff-viewer">
    <div v-if="loading" class="diff-viewer__state">
      <el-skeleton :rows="6" animated />
      <div class="muted">正在读取 diff…</div>
    </div>

    <template v-else-if="error">
      <el-alert type="error" :closable="false" show-icon :title="errorText">
        <template #default>
          <div class="muted mono" style="margin-top: 4px">{{ errorCode || 'DIFF_ERROR' }}</div>
        </template>
      </el-alert>
      <div class="diff-viewer__actions">
        <el-button size="small" @click="emit('retry')">重试</el-button>
        <el-button v-if="canConfigure" size="small" type="primary" plain @click="emit('configure')">
          去配置仓库路径
        </el-button>
      </div>
    </template>

    <template v-else-if="!hasPatch">
      <div class="diff-viewer__state">
        <el-empty description="该提交没有可读的 diff 内容" :image-size="60" />
      </div>
    </template>

    <template v-else>
      <div class="diff-viewer__meta">
        <span class="mono">{{ sha || patch.sha }}</span>
        <span v-if="patch.subject" class="diff-viewer__subject">{{ patch.subject }}</span>
        <span v-if="patch.author" class="muted">{{ patch.author }}</span>
        <span v-if="patch.committed_at" class="muted">{{ patch.committed_at }}</span>
        <el-tag v-if="patch.repository_name" size="small" effect="plain" class="mono">
          {{ patch.repository_name }}
        </el-tag>
        <el-tag v-if="resolvedText" size="small" effect="plain" type="info">{{ resolvedText }}</el-tag>
        <el-button size="small" text @click="copyPatch">复制全部</el-button>
      </div>

      <el-alert
        v-if="truncatedText"
        class="diff-viewer__truncated"
        type="warning"
        :closable="false"
        show-icon
        :title="truncatedText"
      />
      <el-alert
        v-if="binaryText"
        class="diff-viewer__truncated"
        type="info"
        :closable="false"
        show-icon
        :title="binaryText"
      />

      <pre v-if="patch.stat" class="diff-viewer__stat mono">{{ patch.stat }}</pre>
      <pre class="diff-viewer__patch mono" tabindex="0">{{ patch.patch }}</pre>
    </template>
  </div>
</template>

<style scoped>
.diff-viewer__state {
  padding: 8px 2px;
}

.diff-viewer__actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.diff-viewer__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
  font-size: 12px;
}

.diff-viewer__subject {
  font-size: 13px;
  color: var(--sap-text);
}

.diff-viewer__truncated {
  margin-bottom: 8px;
}

.diff-viewer__stat {
  margin: 0 0 8px;
  padding: 8px 10px;
  background: var(--sap-bg-soft);
  border: 1px solid var(--sap-border-soft);
  border-radius: 6px;
  color: var(--sap-text-secondary);
  max-height: 160px;
  overflow: auto;
  white-space: pre;
}

/* 只读 patch：等宽、可复制、可横向滚动，不引入高亮库。 */
.diff-viewer__patch {
  margin: 0;
  padding: 10px 12px;
  background: #1e1e1e;
  color: #d4d4d4;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.55;
  overflow: auto;
  max-height: 520px;
  white-space: pre;
  user-select: text;
}
</style>
