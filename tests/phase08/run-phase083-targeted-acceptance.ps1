param([string]$ContainerName='staiger-bg-phase082-disposable-20261211',[string]$DatabaseName='phase083_fix_20261211')
$ErrorActionPreference='Continue'
$PSNativeCommandUseErrorActionPreference=$false
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$logDir=Join-Path $repo 'evidence/phase083-correction-round'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logPath=Join-Path $logDir '20261211_083_fix_fresh_complete_migration_acceptance.log'
function Invoke-PsqlFile([string]$RelativePath){
 $path=Join-Path $repo $RelativePath; $content=Get-Content -LiteralPath $path -Raw
 $output=$content | docker exec -i $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d $DatabaseName 2>&1
 $exitCode=$LASTEXITCODE
 $script:report += "`n===== $RelativePath (exit $exitCode) =====`n$($output -join "`n")`n"
 if($exitCode -ne 0){$script:report | Set-Content -LiteralPath $logPath; throw "SQL failed ($RelativePath, exit $exitCode): $($output -join "`n")"}
}
$exists=(docker exec $ContainerName psql -X -At -U supabase_admin -d postgres -c "SELECT 1 FROM pg_database WHERE datname='$DatabaseName';" | Out-String).Trim()
if($LASTEXITCODE -ne 0){throw 'Could not query local disposable PostgreSQL'}
if($exists){throw "Refusing to reuse existing database $DatabaseName"}
$create=docker exec $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d postgres -c "CREATE DATABASE $DatabaseName;" 2>&1
if($LASTEXITCODE -ne 0){throw "Could not create fresh disposable database: $($create -join ' ')"}
$report="Fresh disposable database: $DatabaseName`nContainer: $ContainerName`n"
Invoke-PsqlFile 'tests/phase08/db-compat-bootstrap.sql'
Invoke-PsqlFile 'supabase/migrations/20261210000100_phase04_core.sql'
Invoke-PsqlFile 'supabase/migrations/20261210000200_phase05_storage_media.sql'
Invoke-PsqlFile 'supabase/migrations/20261210000300_phase06_auth_authorization.sql'
Invoke-PsqlFile 'tests/phase08/db-pre-migration-fixtures.sql'
Invoke-PsqlFile 'supabase/migrations/20261211000100_phase081_machine_dossier.sql'
Invoke-PsqlFile 'supabase/migrations/20261211000200_phase081_review_corrections.sql'
Invoke-PsqlFile 'supabase/migrations/20261211000300_phase081_authorized_dml_versions.sql'
Invoke-PsqlFile 'supabase/migrations/20261211000400_phase081_editor_preserve_machine_values.sql'
Invoke-PsqlFile 'supabase/migrations/20261211000500_phase082_categories_dynamic_specifications.sql'
Invoke-PsqlFile 'supabase/migrations/20261211000600_phase082_targeted_validation_feedback.sql'
Invoke-PsqlFile 'supabase/migrations/20261212000100_phase083_machine_gallery_management.sql'
Invoke-PsqlFile 'supabase/migrations/20261212000200_phase083_gallery_consistency_recovery.sql'
Invoke-PsqlFile 'tests/phase08/database-phase083-gallery-acceptance.sql'
Invoke-PsqlFile 'tests/phase08/database-phase083-final-corrections.sql'
$report += "`nPASS complete Phase 04-08.3 migration sequence and Phase 08.3 targeted SQL matrices."
$report | Set-Content -LiteralPath $logPath
Write-Output "PASS fresh migration sequence and targeted acceptance; $logPath"
