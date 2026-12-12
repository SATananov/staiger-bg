param([string]$ContainerName='staiger-bg-phase082-disposable-20261211',[string]$Prefix='phase084_accept_20261211_retry16')
$ErrorActionPreference='Continue'; $PSNativeCommandUseErrorActionPreference=$false
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$logDir=Join-Path $repo 'evidence/phase084-acceptance'; New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logPath=Join-Path $logDir '20261211_084_fresh_complete_database_acceptance_retry16.log'
$script:report="Synthetic local PostgreSQL acceptance. Container: $ContainerName`nSeparate fresh databases avoid collisions among historical deterministic fixture IDs.`n"
function Invoke-PsqlFile([string]$database,[string]$relative){
  $path=Join-Path $repo $relative; $sql=Get-Content -LiteralPath $path -Raw
  $out=$sql | docker exec -i $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d $database 2>&1
  $code=$LASTEXITCODE; $script:report += "`n===== $database :: $relative (exit $code) =====`n$($out -join "`n")`n"; $script:report | Set-Content -LiteralPath $logPath
  if($code -ne 0){throw "SQL acceptance failed in $database :: $relative (exit $code): $($out -join ' ')"}
}
function New-FinalDatabase([string]$suffix){
  $database="${Prefix}_${suffix}"; $exists=(@(docker exec $ContainerName psql -X -At -U supabase_admin -d postgres -c "SELECT 1 FROM pg_database WHERE datname='$database';") -join '').Trim()
  if($LASTEXITCODE -ne 0){throw 'Could not query designated local PostgreSQL container.'}; if($exists){throw "Refusing to reuse database '$database'. Use a new prefix."}
  $null=docker exec $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d postgres -c "CREATE DATABASE $database;" 2>&1
  if($LASTEXITCODE -ne 0){throw "Could not create fresh database $database."}; $script:report += "`n===== Fresh database $database =====`n"
  foreach($file in @('tests/phase08/db-compat-bootstrap.sql','supabase/migrations/20261210000100_phase04_core.sql','supabase/migrations/20261210000200_phase05_storage_media.sql','supabase/migrations/20261210000300_phase06_auth_authorization.sql','tests/phase08/db-pre-migration-fixtures.sql','supabase/migrations/20261211000100_phase081_machine_dossier.sql','supabase/migrations/20261211000200_phase081_review_corrections.sql','supabase/migrations/20261211000300_phase081_authorized_dml_versions.sql','supabase/migrations/20261211000400_phase081_editor_preserve_machine_values.sql','supabase/migrations/20261211000500_phase082_categories_dynamic_specifications.sql','supabase/migrations/20261211000600_phase082_targeted_validation_feedback.sql','supabase/migrations/20261212000100_phase083_machine_gallery_management.sql','supabase/migrations/20261212000200_phase083_gallery_consistency_recovery.sql','tests/phase08/database-phase084-legacy-fixtures.sql','supabase/migrations/20261212000300_phase084_technical_documents.sql')){ Invoke-PsqlFile $database $file }
  return $database
}
try {
  $db=New-FinalDatabase 'p081'; Invoke-PsqlFile $db 'tests/phase08/database-acceptance.sql'
  $db=New-FinalDatabase 'corr'; Invoke-PsqlFile $db 'tests/phase08/database-correction-acceptance.sql'
  $db=New-FinalDatabase 'p082'; Invoke-PsqlFile $db 'tests/phase08/database-phase082-acceptance.sql'
  $db=New-FinalDatabase 'p082_editor'; Invoke-PsqlFile $db 'tests/phase08/database-correction-acceptance.sql'; Invoke-PsqlFile $db 'tests/phase08/database-phase082-editor-preservation.sql'
  $db=New-FinalDatabase 'p083_gallery'; Invoke-PsqlFile $db 'tests/phase08/database-phase083-gallery-acceptance.sql'
  $db=New-FinalDatabase 'p083_fix'; Invoke-PsqlFile $db 'tests/phase08/database-phase083-gallery-acceptance.sql'; Invoke-PsqlFile $db 'tests/phase08/database-phase083-final-corrections.sql'
  $db=New-FinalDatabase 'p084'; Invoke-PsqlFile $db 'tests/phase08/database-acceptance.sql'; Invoke-PsqlFile $db 'tests/phase08/database-phase084-acceptance.sql'
  $script:report += "`nPASS full Phase 04-08.4 migration sequence and Phase 08.1, correction, 08.2, 08.3, and 08.4 SQL matrices.`n"
  $script:report | Set-Content -LiteralPath $logPath; Write-Output "PASS fresh complete local database acceptance; $logPath"
} catch { $script:report += "`nFAIL: $($_.Exception.Message)`n"; $script:report | Set-Content -LiteralPath $logPath; throw }
