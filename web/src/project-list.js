// 项目下拉：全局页（今日 / 收件箱 / 搜索 / 评审 / 反馈 / 洞察）共用。
//
// 这六处原来各抄一份 try/catch，且对返回形状的假设不一致（有的当数组，有的当 {items}）。
// 统一在这里归一：失败返回空数组，不因为项目列表失败让整页崩掉。

import { api } from './api.js';

/** @returns {Promise<Array>} 项目列表；失败或空返回 [] */
export async function loadProjectOptions() {
  try {
    const result = await api.listProjects();
    if (Array.isArray(result)) return result;
    return Array.isArray(result?.items) ? result.items : [];
  } catch {
    return [];
  }
}