$ErrorActionPreference = 'Stop'

$project = 'staiger-bg-phase08-local'
$api = 'http://127.0.0.1:56321'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

$env:M09_IMPORT_SUPABASE_URL = $api
$env:M09_IMPORT_DOCKER_PROJECT = $project
$env:M09_IMPORT_EXPECTED_MIGRATIONS = '23'
node (Join-Path $root 'scripts/m09-local-import-preflight.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Local M09 preflight did not pass.' }

$authContainer = "supabase_storage_$project"
$anonKey = (docker exec $authContainer printenv ANON_KEY | Out-String).Trim()
$serviceKey = (docker exec $authContainer printenv SERVICE_KEY | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or -not $anonKey -or -not $serviceKey) { throw 'Local Supabase keys were unavailable; refusing to start the import app.' }

$env:NEXT_PUBLIC_SUPABASE_URL = $api
$env:SUPABASE_URL = $api
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = $anonKey
$env:SUPABASE_SERVICE_ROLE_KEY = $serviceKey
$env:M09_IMPORT_LOCAL_SERVICE_ROLE_KEY = $serviceKey
$env:NEXT_PUBLIC_SITE_URL = 'http://localhost:3001'
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:M09_IMPORT_SERVER = '1'

$stdout = Join-Path $env:TEMP 'staiger-bg-m09-local-app.stdout.log'
$stderr = Join-Path $env:TEMP 'staiger-bg-m09-local-app.stderr.log'
$server = Start-Process -FilePath $env:ComSpec -ArgumentList @('/d','/c','npm run dev -- --port 3001') `
  -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
Write-Output "Local import app started on port 3001 (PID $($server.Id)). Key values were held in process environment only."
