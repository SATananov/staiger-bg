param([string]$ContainerName='staiger-bg-phase082-disposable-20261211',[string]$DatabaseName='phase083_fix_20261211')
$ErrorActionPreference='Stop'
$logDir=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../evidence/phase083-correction-round'))
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logPath=Join-Path $logDir '20261211_083_fix_attach_retire_concurrency.log'
$identity=(docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT m.id::text||'|'||m.row_version::text||'|'||string_agg(a.id::text||':'||a.original_filename,',' ORDER BY a.original_filename) FROM public.machines m JOIN public.media_assets a ON a.source_provenance->>'entity_id'=m.id::text AND a.variant_name='original' AND a.deleted_at IS NULL WHERE m.catalog_number='P083-FINAL-RACE' AND a.original_filename IN ('f083-race-retire-first.png','f083-race-attach-first.png') GROUP BY m.id,m.row_version;").Trim()
if($LASTEXITCODE -ne 0 -or -not $identity){throw 'Could not load race fixture originals'}
$parts=$identity.Split('|'); $machine=$parts[0]; $version=[long]$parts[1]; $assetMap=@{}
foreach($item in $parts[2].Split(',')){ $pair=$item.Split(':'); $assetMap[$pair[1]]=$pair[0] }
function Start-DbSession([string]$Sql){
 $psi=[Diagnostics.ProcessStartInfo]::new('docker'); $psi.UseShellExecute=$false; $psi.RedirectStandardInput=$true; $psi.RedirectStandardOutput=$true; $psi.RedirectStandardError=$true
 $psi.Arguments="exec -i $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d $DatabaseName"
 $proc=[Diagnostics.Process]::new(); $proc.StartInfo=$psi; $null=$proc.Start(); $proc.StandardInput.Write($Sql); $proc.StandardInput.Close(); return $proc
}
function Get-Result($Proc){ $Proc.WaitForExit(); [pscustomobject]@{Exit=$Proc.ExitCode;Out=$Proc.StandardOutput.ReadToEnd();Err=$Proc.StandardError.ReadToEnd()} }
$prefix="SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false); SELECT set_config('request.jwt.claims','{""sub"":""00000000-0000-4000-8000-000000000101"",""role"":""authenticated"",""aal"":""aal2""}',false); SET ROLE authenticated;"
$retireFirst=$assetMap['f083-race-retire-first.png']
$attachFirst=$assetMap['f083-race-attach-first.png']
$versionNow=(docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT row_version FROM public.machines WHERE id='$machine'::uuid;").Trim()
$retireSql="$prefix BEGIN; SELECT id FROM public.media_assets WHERE id='$retireFirst'::uuid FOR UPDATE; SELECT pg_sleep(1); SELECT public.phase083_retire_unassociated_machine_image('$retireFirst'::uuid); COMMIT;"
$attachSql="$prefix SELECT public.phase083_attach_machine_image('$machine'::uuid,'$retireFirst'::uuid,$versionNow::bigint);"
$r1=Start-DbSession $retireSql; Start-Sleep -Milliseconds 200; $a1=Start-DbSession $attachSql
$retireResult=Get-Result $r1; $attachResult=Get-Result $a1
$afterFirst=(docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT (a.deleted_at IS NOT NULL)::text||'|'||count(mm.media_id) FILTER(WHERE mm.deleted_at IS NULL)::text FROM public.media_assets a LEFT JOIN public.machine_media mm ON mm.media_id=a.id WHERE a.id='$retireFirst'::uuid GROUP BY a.id,a.deleted_at;").Trim()
if($retireResult.Exit -ne 0 -or $attachResult.Exit -eq 0 -or $afterFirst -ne 'true|0'){throw "Retirement-first invariant failed: retirement=$($retireResult.Exit), attach=$($attachResult.Exit), final=$afterFirst"}

$versionNow=(docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT row_version FROM public.machines WHERE id='$machine'::uuid;").Trim()
$attachFirstSql="$prefix BEGIN; SELECT id FROM public.media_assets WHERE id='$attachFirst'::uuid FOR UPDATE; SELECT public.phase083_attach_machine_image('$machine'::uuid,'$attachFirst'::uuid,$versionNow::bigint); SELECT pg_sleep(1); COMMIT;"
$retireWaitSql="$prefix SELECT public.phase083_retire_unassociated_machine_image('$attachFirst'::uuid);"
$a2=Start-DbSession $attachFirstSql; Start-Sleep -Milliseconds 200; $r2=Start-DbSession $retireWaitSql
$attachResult2=Get-Result $a2; $retireResult2=Get-Result $r2
$afterSecond=(docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT (a.deleted_at IS NOT NULL)::text||'|'||count(mm.media_id) FILTER(WHERE mm.deleted_at IS NULL)::text FROM public.media_assets a LEFT JOIN public.machine_media mm ON mm.media_id=a.id WHERE a.id='$attachFirst'::uuid GROUP BY a.id,a.deleted_at;").Trim()
if($attachResult2.Exit -ne 0 -or $retireResult2.Exit -eq 0 -or $afterSecond -ne 'false|1'){throw "Association-first invariant failed: attach=$($attachResult2.Exit), retirement=$($retireResult2.Exit), final=$afterSecond"}
$report=@"
Disposable database: $DatabaseName
Machine: $machine
Race A (retire locks root first): retirement exit=$($retireResult.Exit); attach exit=$($attachResult.Exit); final tombstone|active references=$afterFirst
Retirement stdout:
$($retireResult.Out)
$($retireResult.Err)
Attach stdout:
$($attachResult.Out)
$($attachResult.Err)
Race B (attach locks root first): attach exit=$($attachResult2.Exit); retirement exit=$($retireResult2.Exit); final tombstone|active references=$afterSecond
Attach stdout:
$($attachResult2.Out)
$($attachResult2.Err)
Retirement stdout:
$($retireResult2.Out)
$($retireResult2.Err)
PASS both lock order outcomes preserve referential availability; no Storage object deletion.
"@
$report | Set-Content -LiteralPath $logPath
Write-Output "PASS attach-retire races; $logPath"
