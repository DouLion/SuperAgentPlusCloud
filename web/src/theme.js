// 主题切换：浅宣纸（默认）/ 高对比度。
//
// 两套主题的变量都定义在 styles.css 的 [data-theme='paper'] / [data-theme='contrast']，
// 切换就是改 <html data-theme>，并把选择记到 localStorage（键 sap.theme）。
// 只有这两套主题，不引入第三套。

import { ref } from 'vue';

export const THEMES = [
  { value: 'paper', label: '浅宣纸' },
  { value: 'contrast', label: '高对比度' },
];

const STORAGE_KEY = 'sap.theme';
const DEFAULT_THEME = 'paper';

function normalize(value) {
  return value === 'contrast' ? 'contrast' : DEFAULT_THEME;
}

/** 读本地保存的主题；没保存过用浅宣纸。 */
export function readTheme() {
  try {
    return normalize(localStorage.getItem(STORAGE_KEY));
  } catch {
    // 隐私模式下 localStorage 不可用
    return DEFAULT_THEME;
  }
}

/** 应用主题：改 <html data-theme> 并记住选择。返回实际生效的主题值。 */
export function applyTheme(value) {
  const theme = normalize(value);
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* 隐私模式下忽略 */
  }
  return theme;
}

/** 当前主题（响应式）：顶栏按钮与设置页共用同一份状态。 */
export const currentTheme = ref(readTheme());

/** 切换主题；返回切换后的值。 */
export function toggleTheme() {
  currentTheme.value = applyTheme(currentTheme.value === 'paper' ? 'contrast' : 'paper');
  return currentTheme.value;
}

/** 启动时应用一次，避免刷新后闪回默认主题。 */
export function initTheme() {
  currentTheme.value = applyTheme(readTheme());
  return currentTheme.value;
}