param([string]$PostgresBin = 'C:\Program Files\PostgreSQL\17\bin')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$cluster = Join-Path ([System.IO.Path]::GetTempPath()) ('staiger-p2-pg-' + [guid]::NewGuid().ToString('N'))
$data = Join-Path $cluster 'data'
New-Item -ItemType Directory -Path $cluster | Out-Null
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
$listener.Start()
$port = $listener.LocalEndpoint.Port
$listener.Stop()
$started = $false
try {
 & (Join-Path $PostgresBin 'initdb.exe') -D $data -U postgres --auth=trust --encoding=UTF8 --no-locale | Out-Null
 if ($LASTEXITCODE -ne 0) { throw 'initdb failed' }
 & (Join-Path $PostgresBin 'pg_ctl.exe') -D $data -l (Join-Path $cluster 'server.log') -o "-h 127.0.0.1 -p $port" -w start
 if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL start failed' }
 $started = $true
 & (Join-Path $PostgresBin 'psql.exe') -X -h 127.0.0.1 -p $port -U postgres -d postgres -v ON_ERROR_STOP=1 -f (Join-Path $root 'supabase\tests\site_navigation_internal_links.sql')
 if ($LASTEXITCODE -ne 0) { throw 'SQL regression test failed' }
} finally {
 if ($started) {
  & (Join-Path $PostgresBin 'pg_ctl.exe') -D $data -m fast -w stop
 }
 Write-Host "Isolated cluster and logs: $cluster"
}
