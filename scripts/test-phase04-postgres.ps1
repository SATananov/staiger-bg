[CmdletBinding()]
param([string]$Image = 'postgres:16-alpine')
$ErrorActionPreference = 'Stop'
$container = 'sbg-phase04-' + [guid]::NewGuid().ToString('N').Substring(0,12)
$root = Split-Path -Parent $PSScriptRoot
$files = @(
  (Join-Path $root 'supabase/tests/bootstrap.sql'),
  (Join-Path $root 'supabase/migrations/20261210000100_phase04_core.sql'),
  (Join-Path $root 'supabase/tests/phase04_acceptance.sql')
)
try {
  docker image inspect $Image *> $null
  if ($LASTEXITCODE -ne 0) { throw "Docker image is not cached; offline run refused: $Image" }
  docker run --pull=never --name $container --network none -e POSTGRES_PASSWORD=phase04_local_test_only -d $Image | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Could not start isolated PostgreSQL container.' }
  $ready = $false
  for ($i=0; $i -lt 30; $i++) {
    docker exec $container pg_isready -U postgres *> $null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $ready) { throw 'PostgreSQL readiness timeout.' }
  foreach ($file in $files) {
    Write-Host "Running $([IO.Path]::GetFileName($file))"
    Get-Content -LiteralPath $file -Raw -Encoding UTF8 | docker exec -i $container psql -v ON_ERROR_STOP=1 -U postgres -d postgres
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL acceptance failed: $file" }
  }
}
finally {
  docker rm -f $container *> $null
}
