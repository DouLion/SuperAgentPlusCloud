// `npm run test:pg` 的入口：先把 SAP_TEST_PG_URL 设好，再复用 setup-env 的其余配置。
//
// 为什么单独一个文件：项目不引入第三方依赖，Windows 上没法用
// `SAP_TEST_PG_URL=... node ...` 这种前置赋值，只能靠一个 --import 脚本先写环境变量。
// 默认连 sap_test（PG 容器映射到宿主 5433）；需要别的库直接
// `$env:SAP_TEST_PG_URL = "postgres://…"; npm run test:pg`。
process.env.SAP_TEST_PG_URL ??= 'postgres://sap:sap@127.0.0.1:5433/sap_test';

await import('./setup-env.mjs');
