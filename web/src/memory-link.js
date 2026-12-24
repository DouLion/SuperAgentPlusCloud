// 记忆页 ↔ 详情页的往返（P2 §3 US-MD-G1/G4/G5）。
//
// 需求详情、任务详情、主干地图三处原来各抄一份同样的逻辑，抽出来共用：
// 记忆页打开条目时写 sessionStorage 标记；详情页据此显示「← 返回记忆健康」，
// 点返回后清掉标记并回到来源项目。
//
// 深链规则（与 docs/p2/P2-spec.md 一致）：
// - 只滚动 + 高亮，不改 URL、不写 history；
// - 高亮 3000ms 后由 transition 淡出；
// - 目标不存在只给页内提示，不弹 toast。

import { computed } from 'vue';

import { go, memoryTarget } from './nav.js';

/** 记忆页打开条目时写入的来源项目 ID。 */
export const MEMORY_RETURN_KEY = 'sap.memoryReturn';

/** 高亮持续时间（ms）。 */
export const MEMORY_HIGHLIGHT_MS = 3000;

export function readMemoryReturn() {
  try {
    return sessionStorage.getItem(MEMORY_RETURN_KEY) || '';
  } catch {
    // 隐私模式下 sessionStorage 不可用
    return '';
  }
}

export function writeMemoryReturn(projectId) {
  try {
    sessionStorage.setItem(MEMORY_RETURN_KEY, String(projectId || ''));
  } catch {
    /* 隐私模式下忽略 */
  }
}

export function clearMemoryReturn() {
  try {
    sessionStorage.removeItem(MEMORY_RETURN_KEY);
  } catch {
    /* 隐私模式下忽略 */
  }
}

/**
 * 详情页的「返回记忆健康」：是否显示 + 返回动作。
 * @param {object} route vue-router 的 route
 * @param {object} router vue-router 的 router
 * @param {string} fallbackProjectId 标记缺失时回落到的项目
 */
export function useMemoryReturn(route, router, fallbackProjectId) {
  /** 来源是记忆页时才显示：sessionStorage 标记 / ?from=memory / 浏览器历史。 */
  const showMemoryReturn = computed(
    () => String(route.query.from ?? '') === 'memory'
      || Boolean(readMemoryReturn())
      || String(window.history.state?.back ?? '').includes('/memory'),
  );

  function backToMemory() {
    const from = readMemoryReturn();
    clearMemoryReturn(); // 返回后清除（AC-MD-G5-4）
    const target = memoryTarget(from || fallbackProjectId);
    go(router, target.name, target.params);
  }

  return { showMemoryReturn, backToMemory };
}