// 测试进程的默认环境：角色门禁默认关闭，避免与「成员/权限」无关的测试互相干扰。
// 需要验证门禁的测试（center/test/member-gate.test.mjs）在自己的 before 里显式打开。
if (!process.env.SAP_ROLE_ENFORCEMENT) {
  process.env.SAP_ROLE_ENFORCEMENT = 'off';
}