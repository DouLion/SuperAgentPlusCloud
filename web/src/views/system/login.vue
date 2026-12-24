<script setup>
// 独立登录页：未登录必须从这里进入。一个输入框同时支持管理员账号密码与成员授权码。
// 输入 sap_ 开头 → 授权码登录（不需要密码）；其他 → 账号密码登录。
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage, getToken, setToken } from '../../api.js';
import { setCurrentActor } from '../../actor.js';

const router = useRouter();
const loading = ref(false);
const error = ref('');
const identity = ref(null);

const REMEMBER_KEY = 'sap.login.remember';
const logoUrl = `${import.meta.env.BASE_URL}logo.svg`;

const form = reactive({
  identifier: '',
  password: '',
  remember: true,
});

const isCode = computed(() => form.identifier.trim().startsWith('sap_'));
// 手动切换：用户可能拿到的是授权码，但不确定要不要输 sap_ 前缀
const manualCode = ref(false);
const codeMode = computed(() => manualCode.value || isCode.value);

function loadRemembered() {
  try {
    const saved = JSON.parse(localStorage.getItem(REMEMBER_KEY) || 'null');
    if (saved?.username) {
      form.identifier = saved.username;
      form.password = saved.password ?? '';
      form.remember = true;
    }
  } catch {
    // 忽略损坏的本地数据
  }
}

function saveRemembered() {
  try {
    if (form.remember && form.identifier && !isCode.value) {
      localStorage.setItem(REMEMBER_KEY, JSON.stringify({
        username: form.identifier,
        password: form.password,
      }));
    } else {
      localStorage.removeItem(REMEMBER_KEY);
    }
  } catch {
    // 隐私模式下不可写，忽略
  }
}

async function submit() {
  const identifier = form.identifier.trim();
  if (!identifier) {
    ElMessage.warning('请输入账号或授权码');
    return;
  }
  const codeMode = identifier.startsWith('sap_');
  if (!codeMode && !form.password) {
    ElMessage.warning('请输入密码');
    return;
  }

  loading.value = true;
  error.value = '';
  try {
    if (codeMode) {
      setToken(identifier);
    } else {
      const result = await api.login(identifier, form.password);
      setToken(result.token);
    }
    const me = await api.authMe();
    identity.value = me;
    setCurrentActor(me.actor.actor_id);
    try {
      localStorage.setItem('sap.identity', JSON.stringify(me));
    } catch {
      // 忽略
    }
    saveRemembered();
    ElMessage.success(`已登录：${me.actor.display_name}`);
    router.push({ name: 'today' });
  } catch (err) {
    setToken('');
    identity.value = null;
    error.value = codeMode
      ? errorMessage(err, '授权码无效或已失效')
      : errorMessage(err, '账号或密码错误');
  } finally {
    loading.value = false;
  }
}

function clearRemembered() {
  try {
    localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // 忽略
  }
  form.identifier = '';
  form.password = '';
  form.remember = false;
  ElMessage.success('已清除记住的账号');
}

function usePassword() {
  manualCode.value = false;
  form.identifier = '';
  form.password = '';
}

function useCode() {
  manualCode.value = true;
  form.identifier = '';
  form.password = '';
}

onMounted(() => {
  loadRemembered();
  // 已登录的人不该停在登录页：直接进工作台
  if (getToken()) {
    api.authMe()
      .then((me) => {
        setCurrentActor(me.actor.actor_id);
        router.replace({ name: 'today' });
      })
      .catch(() => setToken(''));
  }
});
</script>

<template>
  <div class="login">
    <main class="login__card">
      <header class="login__head">
        <img class="login__mark" :src="logoUrl" alt="" />
        <h1 class="login__title">SuperAgentPlusCloud</h1>
        <p class="login__sub">项目工作台 · 内网自用</p>
      </header>

      <p v-if="error" class="login__error" role="alert">{{ error }}</p>

      <form class="login__form" @submit.prevent="submit">
        <div class="login__switch">
          <button type="button" class="login__tab" :class="{ 'is-active': !codeMode }" @click="usePassword">
            账号密码
          </button>
          <button type="button" class="login__tab" :class="{ 'is-active': codeMode }" @click="useCode">
            授权码
          </button>
        </div>

        <label class="login__field">
          <span class="login__label">{{ codeMode ? '授权码' : '账号' }}</span>
          <input
            v-model="form.identifier"
            class="login__input"
            :placeholder="codeMode ? 'sap_ 开头的授权码' : '账号，如 admin 或 douliyang'"
            autocomplete="username"
            spellcheck="false"
          />
        </label>

        <label v-if="!codeMode" class="login__field">
          <span class="login__label">密码</span>
          <input
            v-model="form.password"
            class="login__input"
            type="password"
            placeholder="密码"
            autocomplete="current-password"
          />
        </label>

        <p v-else class="login__note">授权码由管理员在「成员」页发放，无需密码。</p>

        <div v-if="!codeMode" class="login__row">
          <label class="login__remember">
            <input v-model="form.remember" type="checkbox" />
            记住账号密码
          </label>
          <button v-if="form.remember" type="button" class="login__link" @click="clearRemembered">
            清除
          </button>
        </div>

        <button class="login__submit" type="submit" :disabled="loading">
          {{ loading ? '登录中…' : '登录' }}
        </button>
      </form>

      <p v-if="identity" class="login__who">
        {{ identity.actor.display_name }} · {{ identity.is_admin ? '管理员' : '成员' }}
      </p>

      <footer class="login__foot">
        管理员用账号密码（测试：admin / 123）；成员用管理员发的授权码。
      </footer>
    </main>
  </div>
</template>

<style scoped>
.login {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--sap-pad-lg);
  background: var(--sap-bg);
}

.login__card {
  width: 400px;
  max-width: 100%;
  padding: var(--sap-pad-lg);
  background: var(--sap-bg-card);
  border: 1px solid var(--sap-border);
  border-radius: var(--sap-radius-lg);
}

.login__head {
  margin-bottom: var(--sap-pad-lg);
}

.login__mark {
  width: 40px;
  height: 40px;
  display: block;
  margin-bottom: var(--sap-gap);
}

.login__title {
  margin: 0 0 var(--sap-gap);
  font-size: var(--sap-font-xl);
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--sap-text);
}

.login__sub {
  margin: 0;
  font-size: var(--sap-font-sm);
  color: var(--sap-muted);
}

.login__error {
  margin: 0 0 var(--sap-gap);
  padding: var(--sap-gap) var(--sap-pad);
  font-size: var(--sap-font-sm);
  color: var(--sap-danger);
  background: var(--sap-bg-soft);
  border-left: 2px solid var(--sap-danger);
  border-radius: var(--sap-radius-sm);
}

.login__form {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}

/* 两种登录方式：并列切换，不用 Tab 组件 */
.login__switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sap-gap);
}

.login__tab {
  height: 32px;
  font-size: var(--sap-font-sm);
  color: var(--sap-text-secondary);
  background: var(--sap-bg);
  border: 1px solid var(--sap-border);
  border-radius: var(--sap-radius);
  cursor: pointer;
}

.login__tab.is-active {
  font-weight: 600;
  color: var(--sap-primary);
  background: var(--sap-primary-soft);
  border-color: var(--sap-primary);
}

.login__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.login__label {
  font-size: var(--sap-font-xs);
  color: var(--sap-text-secondary);
}

.login__input {
  height: 36px;
  padding: 0 var(--sap-pad);
  font-size: var(--sap-font-md);
  color: var(--sap-text);
  background: var(--sap-bg);
  border: 1px solid var(--sap-border);
  border-radius: var(--sap-radius);
  outline: none;
}

.login__input:focus {
  border-color: var(--sap-primary);
  box-shadow: 0 0 0 2px var(--sap-primary-soft);
}

.login__note {
  margin: 0;
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

.login__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.login__remember {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--sap-font-sm);
  color: var(--sap-text-secondary);
  cursor: pointer;
}

.login__link {
  padding: 0;
  font-size: var(--sap-font-sm);
  color: var(--sap-primary);
  background: none;
  border: none;
  cursor: pointer;
}

.login__submit {
  height: 36px;
  margin-top: var(--sap-gap);
  font-size: var(--sap-font-md);
  font-weight: 500;
  color: var(--sap-bg-card);
  background: var(--sap-primary);
  border: none;
  border-radius: var(--sap-radius);
  cursor: pointer;
}

.login__submit:hover {
  background: var(--sap-primary-hover);
}

.login__submit:disabled {
  opacity: 0.6;
  cursor: default;
}

.login__who {
  margin: var(--sap-gap) 0 0;
  font-size: var(--sap-font-sm);
  color: var(--sap-text-secondary);
}

.login__foot {
  margin-top: var(--sap-pad);
  padding-top: var(--sap-gap);
  font-size: var(--sap-font-xs);
  line-height: 1.5;
  color: var(--sap-muted);
  border-top: 1px solid var(--sap-border-soft);
}
</style>
