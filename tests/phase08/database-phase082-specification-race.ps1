param(
  [string]$ContainerName = 'staiger-bg-phase082-disposable-20261211',
  [string]$DatabaseName = 'phase082_accept_work10'
)
$ownerId = '00000000-0000-4000-8000-000000000101'
$machineId = (docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT id FROM public.machines WHERE catalog_number='P081-CORR-EDITOR';").Trim()
if ($LASTEXITCODE -ne 0 -or -not $machineId) { throw 'Synthetic draft machine not found for specification race.' }
$expected = (docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT row_version FROM public.machines WHERE id='$machineId';").Trim()
if ($LASTEXITCODE -ne 0 -or -not $expected) { throw 'Could not read the initial aggregate version.' }
$definitionId = '00000000-0000-4000-8000-000000000601'
function New-DatabaseSession([string]$Value) {
  $sql = @"
BEGIN;
SELECT set_config('request.jwt.claim.sub','$ownerId',false);
SELECT set_config('request.jwt.claims','{"sub":"$ownerId","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT * FROM public.phase082_save_machine_specifications('$machineId',$expected,
  jsonb_build_array(jsonb_build_object('definition_id','$definitionId','integer_value','$Value','value_unit','V')));
SELECT pg_sleep(3);
COMMIT;
"@
  $startInfo = [System.Diagnostics.ProcessStartInfo]::new('docker')
  $startInfo.UseShellExecute = $false
  $startInfo.RedirectStandardInput = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  foreach ($argument in @('exec','-i',$ContainerName,'psql','-X','-q','-U','supabase_admin','-d',$DatabaseName,'-v','ON_ERROR_STOP=1')) { $null = $startInfo.ArgumentList.Add($argument) }
  $process = [System.Diagnostics.Process]::new(); $process.StartInfo = $startInfo
  if (-not $process.Start()) { throw 'Could not start concurrent psql session.' }
  $stdout = $process.StandardOutput.ReadToEndAsync(); $stderr = $process.StandardError.ReadToEndAsync()
  $process.StandardInput.Write($sql); $process.StandardInput.Close()
  return [pscustomobject]@{ Process=$process; Stdout=$stdout; Stderr=$stderr }
}
$first = New-DatabaseSession '231'
Start-Sleep -Milliseconds 250
$second = New-DatabaseSession '232'
$first.Process.WaitForExit(); $second.Process.WaitForExit()
$results = @($first,$second)
foreach ($result in $results) { Write-Output "exit=$($result.Process.ExitCode)"; Write-Output $result.Stdout.Result; Write-Output $result.Stderr.Result }
$successes = @($results | Where-Object { $_.Process.ExitCode -eq 0 })
$conflicts = @($results | Where-Object { $_.Process.ExitCode -ne 0 -and $_.Stderr.Result.Contains('stale machine dossier version') })
if ($successes.Count -ne 1 -or $conflicts.Count -ne 1) { throw 'Expected one specification commit and one stale aggregate-version conflict.' }
$state = (docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT row_version||':'||(SELECT integer_value FROM public.machine_specifications WHERE machine_id=m.id AND definition_id='$definitionId') FROM public.machines m WHERE m.id='$machineId';").Trim()
if ($LASTEXITCODE -ne 0 -or $state -ne "$([int64]$expected + 1):231" -and $state -ne "$([int64]$expected + 1):232") { throw "Unexpected final machine version/value '$state' from version $expected." }
Write-Output "PASS DB82-RACE one spec write committed, second stale write rejected; state=$state"