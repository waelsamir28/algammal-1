$ErrorActionPreference = 'Stop'
$serverDir = Join-Path (Resolve-Path 'dist/win-unpacked').Path 'resources/server'
$exe = (Resolve-Path 'dist/win-unpacked/Algammal Print.exe').Path
$env:ELECTRON_RUN_AS_NODE = '1'
$env:NODE_ENV = 'production'
$env:ALGAMMAL_DATA_DIR = Join-Path $env:RUNNER_TEMP 'algammal-smoke-data'
$env:ALGAMMAL_MIGRATIONS_DIR = (Resolve-Path 'drizzle').Path
$env:HOSTNAME = '127.0.0.1'
$env:PORT = '43877'
$init = Start-Process -FilePath $exe -ArgumentList "`"$serverDir/init.cjs`"" -WorkingDirectory $serverDir -PassThru -Wait -RedirectStandardError "$env:RUNNER_TEMP/algammal-init-error.log" -RedirectStandardOutput "$env:RUNNER_TEMP/algammal-init-output.log"
if ($init.ExitCode -ne 0) { Get-Content "$env:RUNNER_TEMP/algammal-init-error.log"; throw "Embedded database initialization failed: $($init.ExitCode)" }
$server = Start-Process -FilePath $exe -ArgumentList "`"$serverDir/server.js`"" -WorkingDirectory $serverDir -PassThru -RedirectStandardError "$env:RUNNER_TEMP/algammal-server-error.log" -RedirectStandardOutput "$env:RUNNER_TEMP/algammal-server-output.log"
try {
  $healthy = $false
  for ($i = 0; $i -lt 60; $i++) {
    if ($server.HasExited) { break }
    try {
      $result = Invoke-RestMethod 'http://127.0.0.1:43877/api/health' -TimeoutSec 3
      if ($result.ok) { $healthy = $true; break }
    } catch { Start-Sleep -Seconds 1 }
  }
  if (-not $healthy) { Get-Content "$env:RUNNER_TEMP/algammal-server-error.log"; throw 'Packaged server failed its health check.' }
  $body = @{ username = 'admin'; password = 'admin123' } | ConvertTo-Json
  $login = Invoke-RestMethod 'http://127.0.0.1:43877/api/auth/login' -Method Post -ContentType 'application/json' -Body $body
  if ($login.user.username -ne 'admin') { throw 'Packaged server failed its login check.' }
  $env:TEST_BASE_URL = 'http://127.0.0.1:43877'
  node tests/desktop-flow.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Packaged server failed the sales and inventory integration test.' }
} finally {
  if (-not $server.HasExited) { Stop-Process -Id $server.Id -Force }
}
