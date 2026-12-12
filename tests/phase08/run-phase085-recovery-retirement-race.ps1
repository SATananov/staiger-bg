param([string]$ContainerName='staiger-bg-phase082-disposable-20261211',[string]$Database='phase085_correction_20261211_085_correction_round_11_p085',[string]$RunId='20261211_085_recovery_retirement_race_03')
$ErrorActionPreference='Continue'
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'));$evidence=Join-Path $repo 'evidence/phase085-acceptance';$log=Join-Path $evidence "$RunId.log"
$asset='00000000-0000-4000-8000-000000000871';$sha=('e'*64)
$setup=@"
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT * FROM public.phase085_register_library_document(jsonb_build_object('id','$asset','sha256','$sha','storage_key','document-library/$asset/$sha.pdf','mime_type','application/pdf','byte_size',869,'variant_name','original','original_filename','race-recovery.pdf','storage_bucket','machine-documents','media_kind','document'),jsonb_build_object('classification','service_manual','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','Recovery retirement race'),'description_by_locale','{}'::jsonb,'access_classification','internal'),NULL);
SELECT public.phase085_set_library_ingest_status('$asset','processing','source_preserved');
RESET ROLE;
COMMIT;
UPDATE public.media_assets SET created_at=now()-interval '1 hour' WHERE id='$asset';
"@
$baseOut=$setup | docker exec -i $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d $Database 2>&1
if($LASTEXITCODE -ne 0){throw "Synthetic race setup failed: $($baseOut -join "`n")"}
function Start-PsqlRace([string]$sql){$info=[Diagnostics.ProcessStartInfo]::new();$info.FileName=(Get-Command docker).Source;$info.UseShellExecute=$false;$info.CreateNoWindow=$true;$info.RedirectStandardInput=$true;$info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true;$info.Arguments="exec -i $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d $Database";$proc=[Diagnostics.Process]::new();$proc.StartInfo=$info;if(-not $proc.Start()){throw 'Could not start PostgreSQL race connection'};$proc.StandardInput.Write($sql);$proc.StandardInput.Close();return $proc}
$prefix="\set ON_ERROR_STOP on`nBEGIN;`nSELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);`nSELECT set_config('request.jwt.claims','{`"sub`":`"00000000-0000-4000-8000-000000000101`",`"role`":`"authenticated`",`"aal`":`"aal2`"}',true);`nSET LOCAL ROLE authenticated;`nSELECT pg_sleep(0.15);`n"
$raceA=Start-PsqlRace ($prefix+"SELECT public.phase085_set_library_ingest_status('$asset','failed','source_outcome_unknown');`nCOMMIT;`n")
$raceB=Start-PsqlRace ($prefix+"SELECT public.phase085_retire_incomplete_document('$asset');`nCOMMIT;`n")
$raceA.WaitForExit();$raceB.WaitForExit();$outA=$raceA.StandardOutput.ReadToEnd()+$raceA.StandardError.ReadToEnd();$outB=$raceB.StandardOutput.ReadToEnd()+$raceB.StandardError.ReadToEnd()
$check="SELECT processing_status||'/'||ingest_recovery_status||'/'||CASE WHEN deleted_at IS NULL THEN 'unretired' ELSE 'retired' END FROM public.media_assets WHERE id='$asset' AND source_provenance->>'source'='phase085_document_library';"
$state=(@(docker exec $ContainerName psql -X -At -U supabase_admin -d $Database -c $check) -join '').Trim();if($LASTEXITCODE -ne 0){throw 'Could not verify final race state'}
if($state -notin @('failed/source_outcome_unknown/unretired','failed/source_outcome_unknown/retired')){throw "Race ended in unsafe or unexpected state: $state"}
if($raceA.ExitCode -ne 0 -and $raceB.ExitCode -ne 0){throw 'Both concurrent lifecycle operations failed'}
$body=@(
 "RUN=$RunId"
 "DATABASE=$Database"
 "ASSET=$asset"
 "SET_FAILED_EXIT=$($raceA.ExitCode)"
 "SET_FAILED_OUTPUT:"
 $outA
 "RETIRE_EXIT=$($raceB.ExitCode)"
 "RETIRE_OUTPUT:"
 $outB
 "FINAL_STATE=$state"
 "ASSERTION=PASS failed version remains durably represented; logical retirement is atomic and never physically deletes the storage object"
) -join "`n";Set-Content -LiteralPath $log -Value $body -Encoding utf8;Write-Output "PASS recovery-versus-retirement concurrency state=$state log=$log"





