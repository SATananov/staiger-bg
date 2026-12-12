param([string]$ContainerName='staiger-bg-phase082-disposable-20261211',[string]$DatabaseName='phase083_accept_20261211_g')
$ErrorActionPreference='Stop'
$logDir=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../evidence/phase083-local-acceptance'))
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logPath=Join-Path $logDir '20261211_083_gallery_concurrency_race.log'
$setupPath=Join-Path $PSScriptRoot 'database-phase083-gallery-race-setup.sql'
$setupSql=Get-Content -LiteralPath $setupPath -Raw
$setupOutput=$setupSql | docker exec -i $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d $DatabaseName 2>&1
if($LASTEXITCODE -ne 0){throw ($setupOutput -join "`n")}
$identity=(docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT m.id::text||'|'||m.row_version::text||'|'||string_agg(mm.media_id::text,'|' ORDER BY mm.media_id) FROM public.machines m JOIN public.machine_media mm ON mm.machine_id=m.id AND mm.deleted_at IS NULL JOIN public.media_assets a ON a.id=mm.media_id AND a.deleted_at IS NULL WHERE m.catalog_number='P083-OWNER-GALLERY' GROUP BY m.id,m.row_version HAVING count(*)>=2;").Trim()
if($LASTEXITCODE -ne 0 -or -not $identity){throw 'Could not load two active images'}
$parts=$identity.Split('|'); $machineId=$parts[0]; $version=$parts[1]; $mediaA=$parts[2]; $mediaB=$parts[3]
function Start-GalleryWrite([string]$media,[bool]$holdLock){
 $psi=[Diagnostics.ProcessStartInfo]::new('docker'); $psi.UseShellExecute=$false; $psi.RedirectStandardInput=$true; $psi.RedirectStandardOutput=$true; $psi.RedirectStandardError=$true
 foreach($arg in @('exec','-i',$ContainerName,'psql','-X','-v','ON_ERROR_STOP=1','-U','supabase_admin','-d',$DatabaseName)){$null=$psi.ArgumentList.Add($arg)}
 $proc=[Diagnostics.Process]::new(); $proc.StartInfo=$psi; $null=$proc.Start()
 $prefix="SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false); SELECT set_config('request.jwt.claims','{""sub"":""00000000-0000-4000-8000-000000000101"",""role"":""authenticated"",""aal"":""aal2""}',false); SET ROLE authenticated;"
 if($holdLock){$sql="$prefix BEGIN; SELECT id FROM public.machines WHERE id='$machineId'::uuid FOR UPDATE; SELECT pg_sleep(1); SELECT public.phase083_set_machine_main_image('$machineId'::uuid,'$media'::uuid,$version::bigint); COMMIT;"}
 else{$sql="$prefix SELECT public.phase083_set_machine_main_image('$machineId'::uuid,'$media'::uuid,$version::bigint);"}
 $proc.StandardInput.Write($sql); $proc.StandardInput.Close(); return $proc
}
$p1=Start-GalleryWrite $mediaA $true; Start-Sleep -Milliseconds 200; $p2=Start-GalleryWrite $mediaB $false; $p1.WaitForExit(); $p2.WaitForExit()
$o1=$p1.StandardOutput.ReadToEnd(); $e1=$p1.StandardError.ReadToEnd(); $o2=$p2.StandardOutput.ReadToEnd(); $e2=$p2.StandardError.ReadToEnd()
$state=(docker exec $ContainerName psql -X -At -U supabase_admin -d $DatabaseName -c "SELECT row_version::text||'|'||count(*) FILTER(WHERE mm.is_main AND mm.deleted_at IS NULL)::text||'|'||COALESCE(max(mm.media_id::text) FILTER(WHERE mm.is_main AND mm.deleted_at IS NULL),'') FROM public.machines m JOIN public.machine_media mm ON mm.machine_id=m.id WHERE m.id='$machineId'::uuid GROUP BY row_version;").Trim()
$exits=@($p1.ExitCode,$p2.ExitCode); $successes=@($exits|Where-Object {$_ -eq 0}).Count; $failures=@($exits|Where-Object {$_ -ne 0}).Count
$report="Machine $machineId; version $version; images $mediaA,$mediaB`nRace A exit=$($p1.ExitCode)`n$o1`n$e1`nRace B exit=$($p2.ExitCode)`n$o2`n$e2`nFinal version|main-count|main-id: $state"
$report | Set-Content -LiteralPath $logPath
if($successes -ne 1 -or $failures -ne 1 -or $state.Split('|')[1] -ne '1'){throw "Concurrency assertion failed. $report"}
'PASS: one gallery main-image write committed; concurrent stale version was rejected; exactly one main remains.' | Add-Content -LiteralPath $logPath
Write-Output "PASS gallery race; $logPath"
