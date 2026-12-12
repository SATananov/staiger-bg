param(
  [string]$ContainerName = 'staiger-bg-phase081-correction-db-20261211',
  [string]$DatabaseName = 'phase081_correction_final2'
)

$machineId = (docker exec $ContainerName psql -X -At -U postgres -d $DatabaseName -c "SELECT id FROM public.machines WHERE catalog_number='P081-CORR-OWNER';").Trim()
if ($LASTEXITCODE -ne 0 -or -not $machineId) { throw 'Could not find the synthetic Owner dossier for media race.' }
$ownerId = '00000000-0000-4000-8000-000000000101'
$mediaA = '00000000-0000-4000-8000-000000000603'
$mediaB = '00000000-0000-4000-8000-000000000604'

function Invoke-DatabaseSql([string]$Sql) {
  $startInfo = [System.Diagnostics.ProcessStartInfo]::new('docker')
  $startInfo.UseShellExecute = $false
  $startInfo.RedirectStandardInput = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  foreach ($argument in @('exec','-i',$ContainerName,'psql','-X','-q','-U','postgres','-d',$DatabaseName,'-v','ON_ERROR_STOP=1')) {
    $null = $startInfo.ArgumentList.Add($argument)
  }
  $process = [System.Diagnostics.Process]::new()
  $process.StartInfo = $startInfo
  if (-not $process.Start()) { throw 'Could not start disposable database session.' }
  $stdout = $process.StandardOutput.ReadToEndAsync()
  $stderr = $process.StandardError.ReadToEndAsync()
  $process.StandardInput.Write($Sql)
  $process.StandardInput.Close()
  $process.WaitForExit()
  return [pscustomobject]@{ ExitCode=$process.ExitCode; Stdout=$stdout.Result; Stderr=$stderr.Result }
}

$seedSql = @"
INSERT INTO public.media_assets(id,storage_key,storage_bucket,original_filename,mime_type,byte_size,media_kind,processing_status,review_status)
VALUES ('$mediaA','correction-round/race-a.png','media-originals','race-a.png','image/png',1024,'image','review','draft'),
       ('$mediaB','correction-round/race-b.png','media-originals','race-b.png','image/png',1024,'image','review','draft')
ON CONFLICT(id) DO NOTHING;
SELECT set_config('request.jwt.claim.sub','$ownerId',false);
SELECT set_config('request.jwt.claims','{"sub":"$ownerId","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT public.phase081_attach_media('machine','$machineId','$mediaA',(SELECT row_version FROM public.machines WHERE id='$machineId'));
SELECT public.phase081_attach_media('machine','$machineId','$mediaB',(SELECT row_version FROM public.machines WHERE id='$machineId'));
RESET ROLE;
"@
$seed = Invoke-DatabaseSql $seedSql
if ($seed.ExitCode -ne 0) { throw "Media race setup failed: $($seed.Stderr)" }

$expectedVersion = (docker exec $ContainerName psql -X -At -U postgres -d $DatabaseName -c "SELECT row_version FROM public.machines WHERE id='$machineId';").Trim()
if ($LASTEXITCODE -ne 0 -or -not $expectedVersion) { throw 'Could not read the initial dossier version for media race.' }

$raceSql = @"
BEGIN;
SELECT set_config('request.jwt.claim.sub','$ownerId',false);
SELECT set_config('request.jwt.claims','{"sub":"$ownerId","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT public.phase081_set_main_image('$machineId','{0}',$expectedVersion);
SELECT pg_sleep(2);
COMMIT;
"@
$first = $raceSql.Replace('{0}',$mediaA)
$second = $raceSql.Replace('{0}',$mediaB)

function Start-DatabaseSession([string]$Sql) {
  $startInfo = [System.Diagnostics.ProcessStartInfo]::new('docker')
  $startInfo.UseShellExecute = $false
  $startInfo.RedirectStandardInput = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  foreach ($argument in @('exec','-i',$ContainerName,'psql','-X','-q','-U','postgres','-d',$DatabaseName,'-v','ON_ERROR_STOP=1')) {
    $null = $startInfo.ArgumentList.Add($argument)
  }
  $process = [System.Diagnostics.Process]::new()
  $process.StartInfo = $startInfo
  if (-not $process.Start()) { throw 'Could not start concurrent media transaction.' }
  $stdout = $process.StandardOutput.ReadToEndAsync()
  $stderr = $process.StandardError.ReadToEndAsync()
  $process.StandardInput.Write($Sql)
  $process.StandardInput.Close()
  return [pscustomobject]@{ Process=$process; Stdout=$stdout; Stderr=$stderr }
}

$left = Start-DatabaseSession $first
Start-Sleep -Milliseconds 250
$right = Start-DatabaseSession $second
$left.Process.WaitForExit()
$right.Process.WaitForExit()
$results = @($left,$right)
$successes = @($results | Where-Object { $_.Process.ExitCode -eq 0 })
$conflicts = @($results | Where-Object { $_.Process.ExitCode -ne 0 -and $_.Stderr.Result.Contains('stale version or machine unavailable') })
foreach ($result in $results) {
  Write-Output "exit=$($result.Process.ExitCode)"
  Write-Output $result.Stdout.Result
  Write-Output $result.Stderr.Result
}
if ($successes.Count -ne 1 -or $conflicts.Count -ne 1) { throw 'Expected one main-image mutation and one stale-version conflict.' }

$state = docker exec $ContainerName psql -X -At -U postgres -d $DatabaseName -c "SELECT row_version || ':' || (SELECT count(*) FROM public.machine_media WHERE machine_id='$machineId' AND is_main AND deleted_at IS NULL) FROM public.machines WHERE id='$machineId';"
if ($LASTEXITCODE -ne 0) { throw 'Could not verify the media race result.' }
$parts = $state.Trim().Split(':')
if ($parts.Count -ne 2 -or [int64]$parts[0] -ne ([int64]$expectedVersion + 3) -or $parts[1] -ne '1') {
  throw "Unexpected media race aggregate state '$state' from version $expectedVersion."
}
Write-Output "PASS CORR-MEDIA-RACE one committed selection, one stale conflict, exactly one main image, version=$($parts[0])."
