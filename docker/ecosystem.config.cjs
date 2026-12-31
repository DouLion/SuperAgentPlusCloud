// PM2 进程定义：容器是常驻底座，业务进程由 PM2 管。
//
// 为什么不用 docker restart：改一行代码不该把整个容器（连同 MCP 连接、正在跑的会话）
// 重启一遍。改代码 → `pm2 reload <name>`；只有改容器（Dockerfile / 基础镜像）才
// `docker compose up --build`。
//
// 进程名与容器名无关：`sap-center` / `mcp-center` 是 PM2 里的服务名。
// 数据库（PostgreSQL）和模型服务（vLLM）不在这个文件里——它们各自是独立容器，
// 生命周期不归 PM2 也不归对方。
module.exports = {
  apps: [
    {
      name: 'sap-center',
      script: '/app/center/bin/center.mjs',
      cwd: '/app',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      // 优雅退出：Center 要保证请求处理完再退，别把在做的事掐断
      kill_timeout: 30000,
      // 同时写文件（挂到 /sap/logs）与容器 stdout（pm2-runtime 会转发）
      out_file: '/sap/logs/sap-center.out.log',
      error_file: '/sap/logs/sap-center.err.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'mcp-center',
      script: '/app/mcp-center/server.mjs',
      cwd: '/app',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      kill_timeout: 10000,
      out_file: '/sap/logs/mcp-center.out.log',
      error_file: '/sap/logs/mcp-center.err.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      env: {
        // HTTP 传输：独立端口 8788，不和 Center 的 8787 共用
        // （共用就得有个转发层，依赖方向会反过来）
        MCP_TRANSPORT: 'http',
        MCP_HOST: '0.0.0.0',
        MCP_PORT: '8788',
        CENTER_URL: 'http://127.0.0.1:8787',
      },
    },
  ],
};
