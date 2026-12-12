param(
  [string]$ContainerName = 'staiger-bg-phase081-db-final-20261211',
  [string]$DatabaseName = 'phase081_acceptance_final2'
)

$ownerId = '00000000-0000-4000-8000-000000000101'
$categoryId = '00000000-0000-4000-8000-000000000201'
$expectedVersion = [int64](docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT row_version FROM public.machines WHERE catalog_number='P081-CONCURRENT-001';")
if ($LASTEXITCODE -ne 0 -or $expectedVersion -lt 1) { throw 'Could not read the initial dossier version for concurrent write test.' }
$dossierSql = @"
BEGIN;
SELECT set_config('request.jwt.claim.sub','$ownerId',false);
SELECT set_config('request.jwt.claims','{"sub":"$ownerId","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT * FROM public.phase081_save_machine_dossier(
  (SELECT id FROM public.machines WHERE catalog_number='P081-CONCURRENT-001'),$expectedVersion,
  jsonb_build_object('catalog_number','P081-CONCURRENT-001','category_id','$categoryId',
    'condition','unknown','title','Concurrent write','offerings','[]'::jsonb));
SELECT pg_sleep(3);
COMMIT;
"@

function Start-DatabaseSession([string]$Sql) {
  $startInfo = [System.Diagnostics.ProcessStartInfo]::new('docker')
  $startInfo.UseShellExecute = $false
  $startInfo.RedirectStandardInput = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  foreach ($argument in @('exec','-i',$ContainerName,'psql','-X','-q','-U','supabase_admin','-d',$DatabaseName,'-v','ON_ERROR_STOP=1')) {
    $null = $startInfo.ArgumentList.Add($argument)
  }
  $process = [System.Diagnostics.Process]::new()
  $process.StartInfo = $startInfo
  if (-not $process.Start()) { throw 'Could not start docker psql session.' }
  $stdout = $process.StandardOutput.ReadToEndAsync()
  $stderr = $process.StandardError.ReadToEndAsync()
  $process.StandardInput.Write($Sql)
  $process.StandardInput.Close()
  return [pscustomobject]@{ Process = $process; Stdout = $stdout; Stderr = $stderr }
}

$first = Start-DatabaseSession $dossierSql
Start-Sleep -Milliseconds 300
$second = Start-DatabaseSession $dossierSql
$first.Process.WaitForExit()
$second.Process.WaitForExit()

$results = @($first,$second)
$successes = @($results | Where-Object { $_.Process.ExitCode -eq 0 })
$conflicts = @($results | Where-Object {
  $_.Process.ExitCode -ne 0 -and $_.Stderr.Result.Contains('stale version or machine not editable')
})
foreach ($result in $results) {
  Write-Output "exit=$($result.Process.ExitCode)"
  Write-Output $result.Stdout.Result
  Write-Output $result.Stderr.Result
}
if ($successes.Count -ne 1 -or $conflicts.Count -ne 1) {
  throw 'Expected one successful write and one stale-version conflict.'
}

$version = [int64](docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT row_version FROM public.machines WHERE catalog_number='P081-CONCURRENT-001';")
if ($LASTEXITCODE -ne 0 -or $version -ne ($expectedVersion + 2)) {
  throw "Expected the single committed dossier+translation transaction to advance twice from $expectedVersion, observed '$version'."
}
Write-Output "PASS DB-15 concurrent optimistic writes: one commit, one stale conflict, aggregate row_version=$version."
