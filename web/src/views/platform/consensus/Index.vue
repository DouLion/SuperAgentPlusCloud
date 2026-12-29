<script setup>
// 团队共识（L7 跨项目共享记忆）：团队约定包。
// 可视化：包列表 + 规则明细；可管理：新建 / 启用 / 退役。
// 团队约定是「至少 2 个项目验证过」才进来的共享内容；项目导入后形成快照，改团队模板不覆盖既有项目。
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import PageShell from '../../../components/PageShell.vue';
import Panel from '../../../components/Panel.vue';
import EmptyState from '../../../components/EmptyState.vue';
import StatusTag from '../../../components/StatusTag.vue';

const loading = ref(false);
const packs = ref([]);
const selectedId = ref('');
const createVisible = ref(false);
const submitting = ref(false);
const form = reactive({ name: '', description: '', rules: '' });

const selected = computed(
  () => packs.value.find((one) => one.pack_id === selectedId.value) || packs.value[0] || null,
);

/** 规则支持数组或 JSON 字符串（后端 rules 字段）。 */
function parseRules(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    }
  }
  return [];
}

const selectedRules = computed(() => parseRules(selected.value?.rules));

/** 规则强度的人话标签。后端枚举是 must/should/preference，may 兼容旧写法。 */
const RULE_SEVERITY_TEXT = { must: '必须', should: '建议', preference: '可选', may: '可选' };
const RULE_SEVERITY_TAG = { must: 'danger', should: 'warning', preference: 'info', may: 'info' };

/** 规则分类；没有中文映射的分类直接不显示，不把英文枚举摆到人眼前。 */
const RULE_CATEGORY_TEXT = {
  api: '接口',
  naming: '命名',
  style: '风格',
  data: '数据',
  security: '安全',
  doc: '文档',
  other: '其他',
};

function isRuleObject(rule) {
  return !!rule && typeof rule === 'object';
}

function ruleTitle(rule) {
  return rule.title || rule.text || rule.rule || rule.key || '';
}

function severityText(value) {
  if (!value) return '';
  return RULE_SEVERITY_TEXT[value] || value;
}

function categoryText(value) {
  return RULE_CATEGORY_TEXT[value] || '';
}

/** 取值与示例可能是字符串、数组或对象；对象展开成「字段：值」，不打原始 JSON。 */
function displayValue(value) {
  if (value === null || value === undefined || value === '') return '';
  if (Array.isArray(value)) return value.map(displayValue).filter(Boolean).join('，');
  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([key, item]) => {
        const text = displayValue(item);
        return text ? `${key}：${text}` : '';
      })
      .filter(Boolean)
      .join('，');
  }
  return String(value);
}

async function load() {
  loading.value = true;
  try {
    const rows = await api.listConventionPacks({ scope: 'team' });
    packs.value = Array.isArray(rows) ? rows : (rows?.items ?? []);
    if (!selected.value && packs.value.length) selectedId.value = packs.value[0].pack_id;
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载团队约定失败'));
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  Object.assign(form, { name: '', description: '', rules: '' });
  createVisible.value = true;
}

async function submitCreate() {
  if (!form.name.trim()) {
    ElMessage.warning('请填写约定包名称');
    return;
  }
  submitting.value = true;
  try {
    const created = await api.createConventionPack({
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      scope: 'team',
      rules: parseRules(form.rules),
    });
    ElMessage.success(`团队约定已创建：${created.pack_id}（草稿，启用后才生效）`);
    createVisible.value = false;
    selectedId.value = created.pack_id;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '创建失败'));
  } finally {
    submitting.value = false;
  }
}

async function activate(pack) {
  try {
    await api.activateConventionPack(pack.pack_id, { reason: '团队共识页启用' });
    ElMessage.success('已启用');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '启用失败'));
  }
}

async function retire(pack) {
  try {
    await ElMessageBox.confirm(
      `退役「${pack.name}」？退役后停止生效，历史保留。`,
      '退役团队约定',
      { type: 'warning', confirmButtonText: '退役', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  try {
    await api.retireConventionPack(pack.pack_id, { reason: '团队共识页退役' });
    ElMessage.success('已退役');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '退役失败'));
  }
}

onMounted(load);
</script>

<template>
  <PageShell title="团队共识" subtitle="跨项目共享的约定与规则：至少 2 个项目验证过才进来">
    <div v-loading="loading">
      <Panel title="团队约定包">
        <template #extra>
          <el-button size="small" type="primary" plain @click="openCreate">新建团队约定</el-button>
        </template>

        <EmptyState v-if="!packs.length" description="还没有团队约定" :height="'160px'" />
        <el-table v-else :data="packs" size="small" @row-click="(row) => (selectedId = row.pack_id)">
          <el-table-column label="约定包" min-width="220">
            <template #default="{ row }">
              <div>{{ row.name }}</div>
              <div class="muted">{{ row.description || '（无说明）' }}</div>
            </template>
          </el-table-column>
          <el-table-column label="版本" width="80" align="right">
            <template #default="{ row }">{{ row.version ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="规则数" width="90" align="right">
            <template #default="{ row }">{{ parseRules(row.rules).length }}</template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <StatusTag group="convention" :value="row.status" />
            </template>
          </el-table-column>
          <el-table-column label="更新时间" width="160">
            <template #default="{ row }">{{ formatTime(row.activated_at || row.created_at) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="160">
            <template #default="{ row }">
              <el-button
                v-if="row.status === 'draft'"
                size="small"
                text
                type="primary"
                @click.stop="activate(row)"
              >
                启用
              </el-button>
              <el-button
                v-if="row.status === 'active'"
                size="small"
                text
                @click.stop="retire(row)"
              >
                退役
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </Panel>

      <Panel v-if="selected" :title="`规则明细 · ${selected.name}`">
        <div class="muted" style="margin-bottom: 8px">{{ selected.description || '（无说明）' }}</div>
        <EmptyState v-if="!selectedRules.length" description="这个约定包还没有规则" :height="'120px'" />
        <ol v-else class="rule-list">
          <li v-for="(rule, index) in selectedRules" :key="index" class="rule-list__item">
            <template v-if="isRuleObject(rule)">
              <div class="rule-list__head">
                <span class="rule-list__title">{{ ruleTitle(rule) }}</span>
                <el-tag
                  v-if="rule.severity"
                  size="small"
                  effect="plain"
                  :type="RULE_SEVERITY_TAG[rule.severity] || 'info'"
                >
                  {{ severityText(rule.severity) }}
                </el-tag>
                <span v-if="categoryText(rule.category)" class="rule-list__category">
                  {{ categoryText(rule.category) }}
                </span>
              </div>
              <div v-if="displayValue(rule.value)" class="rule-list__line">
                取值：{{ displayValue(rule.value) }}
              </div>
              <div v-if="rule.rationale" class="rule-list__line">{{ rule.rationale }}</div>
              <ul v-if="rule.examples && rule.examples.length" class="rule-list__examples">
                <li v-for="(example, i) in rule.examples" :key="i">
                  {{ displayValue(example) || String(example) }}
                </li>
              </ul>
            </template>
            <template v-else>{{ String(rule ?? '') }}</template>
          </li>
        </ol>
      </Panel>
    </div>

    <el-dialog v-model="createVisible" title="新建团队约定" width="620px">
      <el-form label-width="88px">
        <el-form-item label="名称">
          <el-input v-model="form.name" placeholder="如：前端命名约定" />
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="form.description" placeholder="这套约定解决什么问题" />
        </el-form-item>
        <el-form-item label="规则">
          <el-input
            v-model="form.rules"
            type="textarea"
            :rows="6"
            placeholder="一条一行；也可以贴 JSON 数组"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>
  </PageShell>
</template>

<style scoped>
.rule-list {
  margin: 0;
  padding-left: 20px;
}

.rule-list__item {
  font-size: var(--sap-font-sm);
  line-height: 1.7;
}

.rule-list__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sap-gap);
  align-items: center;
}

.rule-list__title {
  color: var(--sap-text);
}

.rule-list__category {
  color: var(--sap-text-3);
  font-size: var(--sap-font-xs);
}

.rule-list__line {
  color: var(--sap-text-2);
  font-size: var(--sap-font-xs);
}

.rule-list__examples {
  margin: 0;
  padding-left: var(--sap-pad);
  color: var(--sap-text-3);
  font-size: var(--sap-font-xs);
}
</style>