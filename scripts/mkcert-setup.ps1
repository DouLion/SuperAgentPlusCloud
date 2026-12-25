# 生成本地受信任的 HTTPS 证书（mkcert）。
#
# 为什么需要：录音用 getUserMedia()，浏览器只在「安全上下文」允许调用——
# 也就是 HTTPS，或者 localhost / 127.0.0.1。用局域网 IP 或域名访问时，
# 非 HTTPS 页面拿不到麦克风。
#
# 这个脚本做三件事：
#   1. 确保 mkcert 可用（已装就用；没装尝试 winget 安装；再不行给手动下载地址）
#   2. mkcert -install  —— 把本地 CA 装进系统信任库（只需一次）
#   3. 为 localhost / 127.0.0.1 / 本机局域网 IP 生成证书到 certs/
#
# 用法（仓库根目录）：
#   pwsh -File scripts/mkcert-setup.ps1
#   pwsh -File scripts/mkcert-setup.ps1 -ExtraHosts "sap.example.com","192.168.1.50"
#
# 生成后 Center 会自动启用 HTTPS（见 center/src/http/tls.mjs）：
#   certs/center.crt + certs/center-key.pem 存在即启用，默认端口 8443。
#
# 注意：
#   · Chrome / Edge 用 Windows 证书库，装完 CA 立刻生效；
#   · Firefox 用它自己的证书库，需要手动导入 certs/rootCA.pem
#     （设置 → 隐私与安全 → 证书 → 查看证书 → 证书颁发机构 → 导入）。

param(
  [string[]]$ExtraHosts = @(),
  [string]$OutputDir = "certs"
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$certDir = Join-Path $repoRoot $OutputDir

Write-Host "=== 1/3 检查 mkcert ===" -ForegroundColor Cyan

function Test-Command($name) {
  return [bool](Get-Command $name -ErrorAction SilentlyContinue)
}

if (-not (Test-Command 'mkcert')) {
  Write-Host "mkcert 未安装，尝试用 winget 安装…"
  if (Test-Command 'winget') {
    winget install --id FiloSottile.mkcert --accept-package-agreements --accept-source-agreements --silent
    # winget 装完可能不在当前 PATH 里，刷新一下
    $env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
                [System.Environment]::GetEnvironmentVariable('Path', 'User')
  }
}

if (-not (Test-Command 'mkcert')) {
  Write-Host ""
  Write-Host "自动安装失败。请手动二选一：" -ForegroundColor Yellow
  Write-Host "  1) 下载 https://github.com/FiloSottile/mkcert/releases 的 mkcert-windows-amd64.exe"
  Write-Host "     改名 mkcert.exe 放到 PATH 里（如 C:\Users\$env:USERNAME\bin）"
  Write-Host "  2) 或者用 scoop：scoop install mkcert"
  exit 1
}

$mkcertVersion = (& mkcert -version 2>&1 | Select-Object -First 1)
Write-Host "mkcert: $mkcertVersion"

Write-Host ""
Write-Host "=== 2/3 安装本地 CA 到系统信任库 ===" -ForegroundColor Cyan
Write-Host "（会弹窗请求管理员权限；已经装过会提示 already installed）"
# mkcert 把「已安装」这类提示写 stderr，PowerShell 会当成错误；
# 这里临时放宽，避免因为提示信息中断脚本。
$previousPreference = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
  & mkcert -install 2>&1 | ForEach-Object { Write-Host "  $_" }
  if ($LASTEXITCODE -ne 0) {
    Write-Host "mkcert -install 失败（可能需要管理员权限，右键「以管理员身份运行」）" -ForegroundColor Yellow
  }
} finally {
  $ErrorActionPreference = $previousPreference
}

# CA 根证书位置：Firefox 需要手动导入这个
$caroot = (& mkcert -CAROOT 2>&1 | Select-Object -First 1).Trim()
$rootCa = Join-Path $caroot 'rootCA.pem'

Write-Host ""
Write-Host "=== 3/3 生成证书 ===" -ForegroundColor Cyan

# 收集本机局域网 IP，这样手机/其他电脑用 IP 访问也能匹配证书
$hosts = @('localhost', '127.0.0.1', '::1')
try {
  $localIps = [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) |
    Where-Object { $_.AddressFamily -eq 'InterNetwork' } |
    ForEach-Object { $_.IPAddressToString }
  $hosts += $localIps
} catch {
  Write-Host "获取本机 IP 失败（不影响）：$($_.Exception.Message)"
}
$hosts += $ExtraHosts
$hosts = $hosts | Where-Object { $_ } | Select-Object -Unique

Write-Host "证书覆盖：$($hosts -join ', ')"

New-Item -ItemType Directory -Force -Path $certDir | Out-Null
Push-Location $certDir
try {
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    & mkcert -key-file center-key.pem -cert-file center.crt @hosts 2>&1 | ForEach-Object { Write-Host "  $_" }
    if ($LASTEXITCODE -ne 0) {
      Write-Host "mkcert 生成证书失败" -ForegroundColor Red
      exit 1
    }
  } finally {
    $ErrorActionPreference = $previousPreference
  }
} finally {
  Pop-Location
}

# 把根证书复制一份到 certs/，方便 Firefox 导入
if (Test-Path $rootCa) {
  Copy-Item $rootCa (Join-Path $certDir 'rootCA.pem') -Force
}

Write-Host ""
Write-Host "=== 完成 ===" -ForegroundColor Green
Write-Host "证书：$certDir\center.crt"
Write-Host "私钥：$certDir\center-key.pem"
if (Test-Path $rootCa) {
  Write-Host "根证书：$certDir\rootCA.pem（Firefox 需要手动导入这个）"
}
Write-Host ""
Write-Host "下一步："
Write-Host "  1) 重启 Center（docker compose restart center，或 npm run center）"
Write-Host "  2) 打开 https://localhost:8443/sap-cloud/ —— 地址栏应是锁头"
Write-Host "  3) 用局域网 IP 访问也走 https://<ip>:8443，录音即可用"
Write-Host ""
Write-Host "端口：HTTP 仍是 8787（兼容健康检查），HTTPS 默认 8443"
Write-Host "      可用 SAP_CENTER_TLS_PORT 改，SAP_CENTER_HTTPS=0 可强制关闭"
