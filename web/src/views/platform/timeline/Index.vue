<script setup>
// 日程：中间月历 + 右侧当天事件列表。
// 事件先存 localStorage（sap.calendar.events），后端表与接口就绪后再迁。
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import PageShell from '../../../components/PageShell.vue';
import { api } from '../../../api.js';

const STORAGE_KEY = 'sap.calendar.events';
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

const today = new Date();
const cursor = ref(new Date(today.getFullYear(), today.getMonth(), 1));
const selectedDate = ref(toDateKey(today));
const events = ref([]);
const projects = ref([]);

const form = reactive({ title: '', time: '', project_id: '' });

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadEvents() {
  try {
    events.value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    events.value = [];
  }
}

function saveEvents() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events.value));
  } catch {
    // 隐私模式下不可写，忽略
  }
}

/** 当月 42 个格子（6 周 × 7 天），从周一开始。 */
const cells = computed(() => {
  const year = cursor.value.getFullYear();
  const month = cursor.value.getMonth();
  const first = new Date(year, month, 1);
  // getDay(): 0=周日；转成周一起始
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - offset);
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = toDateKey(date);
    return {
      key,
      day: date.getDate(),
      inMonth: date.getMonth() === month,
      isToday: key === toDateKey(today),
      count: events.value.filter((one) => one.date === key).length,
    };
  });
});

const monthLabel = computed(() => `${cursor.value.getFullYear()} 年 ${cursor.value.getMonth() + 1} 月`);

const dayEvents = computed(() =>
  events.value
    .filter((one) => one.date === selectedDate.value)
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || ''))),
);

function shiftMonth(step) {
  cursor.value = new Date(cursor.value.getFullYear(), cursor.value.getMonth() + step, 1);
}

function goToday() {
  cursor.value = new Date(today.getFullYear(), today.getMonth(), 1);
  selectedDate.value = toDateKey(today);
}

function pickDay(cell) {
  selectedDate.value = cell.key;
  if (!cell.inMonth) {
    const [y, m] = cell.key.split('-').map(Number);
    cursor.value = new Date(y, m - 1, 1);
  }
}

function addEvent() {
  const title = form.title.trim();
  if (!title) {
    ElMessage.warning('请填写事件标题');
    return;
  }
  events.value = [
    ...events.value,
    {
      id: `evt_${Date.now()}`,
      date: selectedDate.value,
      time: form.time || '',
      title,
      project_id: form.project_id || '',
      created_at: new Date().toISOString(),
    },
  ];
  saveEvents();
  form.title = '';
  form.time = '';
  form.project_id = '';
  ElMessage.success('已添加');
}

function removeEvent(id) {
  events.value = events.value.filter((one) => one.id !== id);
  saveEvents();
}

function projectName(id) {
  return projects.value.find((one) => one.project_id === id)?.name || '';
}

onMounted(async () => {
  loadEvents();
  try {
    projects.value = await api.listProjects();
  } catch {
    projects.value = [];
  }
});
</script>

<template>
  <PageShell title="日程" subtitle="项目里程碑与团队事件">
    <div class="timeline">
      <section class="timeline__calendar">
        <header class="timeline__head">
          <el-button size="small" @click="shiftMonth(-1)">上一月</el-button>
          <h2 class="timeline__month">{{ monthLabel }}</h2>
          <el-button size="small" @click="shiftMonth(1)">下一月</el-button>
          <el-button size="small" text @click="goToday">今天</el-button>
        </header>

        <div class="timeline__week">
          <span v-for="day in WEEKDAYS" :key="day" class="timeline__weekday">{{ day }}</span>
        </div>

        <div class="timeline__grid">
          <button
            v-for="cell in cells"
            :key="cell.key"
            type="button"
            class="timeline__cell"
            :class="{
              'is-outside': !cell.inMonth,
              'is-today': cell.isToday,
              'is-selected': cell.key === selectedDate,
            }"
            @click="pickDay(cell)"
          >
            <span class="timeline__day">{{ cell.day }}</span>
            <span v-if="cell.count" class="timeline__count">{{ cell.count }}</span>
          </button>
        </div>
      </section>

      <aside class="timeline__side">
        <h3 class="timeline__side-title">{{ selectedDate }} 的事件</h3>

        <form class="timeline__form" @submit.prevent="addEvent">
          <input v-model="form.title" class="timeline__input" placeholder="事件标题，如：SKBY2 验收会" />
          <div class="timeline__row">
            <input v-model="form.time" class="timeline__input" type="time" />
            <select v-model="form.project_id" class="timeline__input">
              <option value="">不关联项目</option>
              <option v-for="project in projects" :key="project.project_id" :value="project.project_id">
                {{ project.name }}
              </option>
            </select>
          </div>
          <el-button size="small" type="primary" native-type="submit">添加</el-button>
        </form>

        <p v-if="dayEvents.length === 0" class="timeline__empty">这一天还没有事件</p>

        <ul v-else class="timeline__list">
          <li v-for="event in dayEvents" :key="event.id" class="timeline__item">
            <div class="timeline__item-main">
              <span class="timeline__time">{{ event.time || '全天' }}</span>
              <span class="timeline__title">{{ event.title }}</span>
              <span v-if="event.project_id" class="timeline__project">{{ projectName(event.project_id) }}</span>
            </div>
            <button type="button" class="timeline__remove" title="删除" @click="removeEvent(event.id)">×</button>
          </li>
        </ul>
      </aside>
    </div>
  </PageShell>
</template>

<style scoped>
.timeline {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: var(--sap-gap);
  min-height: 0;
}

.timeline__calendar {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding: var(--sap-pad);
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
}

.timeline__head {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
}

.timeline__month {
  flex: 1;
  margin: 0;
  font-size: var(--sap-font-lg);
  font-weight: 600;
  text-align: center;
  color: var(--sap-text);
}

.timeline__week {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--sap-gap);
}

.timeline__weekday {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
  text-align: center;
}

.timeline__grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--sap-gap);
}

.timeline__cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 64px;
  padding: 0;
  font: inherit;
  color: var(--sap-text);
  background: var(--sap-bg);
  border: none;
  border-radius: var(--sap-radius-sm);
  cursor: pointer;
}

.timeline__cell:hover {
  background: var(--sap-bg-hover);
}

.timeline__cell.is-outside {
  color: var(--sap-muted);
  opacity: 0.5;
}

.timeline__cell.is-today .timeline__day {
  font-weight: 700;
  color: var(--sap-primary);
}

.timeline__cell.is-selected {
  background: var(--sap-primary-soft);
  outline: 1px solid var(--sap-primary);
}

.timeline__day {
  font-size: var(--sap-font-md);
}

.timeline__count {
  min-width: 16px;
  padding: 0 4px;
  font-size: var(--sap-font-xs);
  line-height: 16px;
  color: var(--sap-bg-card);
  background: var(--sap-primary);
  border-radius: 8px;
}

.timeline__side {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding: var(--sap-pad);
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
  overflow-y: auto;
}

.timeline__side-title {
  margin: 0;
  font-size: var(--sap-font-md);
  font-weight: 600;
  color: var(--sap-text);
}

.timeline__form {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding-bottom: var(--sap-gap);
  border-bottom: 1px solid var(--sap-border-soft);
}

.timeline__row {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: var(--sap-gap);
}

.timeline__input {
  height: 32px;
  padding: 0 var(--sap-gap);
  font-size: var(--sap-font-sm);
  color: var(--sap-text);
  background: var(--sap-bg);
  border: 1px solid var(--sap-border);
  border-radius: var(--sap-radius-sm);
  outline: none;
}

.timeline__input:focus {
  border-color: var(--sap-primary);
}

.timeline__empty {
  margin: 0;
  font-size: var(--sap-font-sm);
  color: var(--sap-muted);
}

.timeline__list {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  margin: 0;
  padding: 0;
  list-style: none;
}

.timeline__item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--sap-gap);
  padding: var(--sap-gap);
  background: var(--sap-bg);
  border-radius: var(--sap-radius-sm);
}

.timeline__item-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.timeline__time {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

.timeline__title {
  font-size: var(--sap-font-sm);
  color: var(--sap-text);
}

.timeline__project {
  font-size: var(--sap-font-xs);
  color: var(--sap-text-secondary);
}

.timeline__remove {
  flex: 0 0 auto;
  padding: 0 4px;
  font-size: var(--sap-font-md);
  line-height: 1;
  color: var(--sap-muted);
  background: none;
  border: none;
  cursor: pointer;
}

.timeline__remove:hover {
  color: var(--sap-danger);
}

@media (max-width: 1100px) {
  .timeline {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>