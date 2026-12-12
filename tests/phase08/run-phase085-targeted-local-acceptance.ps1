param([string]$ContainerName='staiger-bg-phase082-disposable-20261211',[string]$RunId='20261211_085_correction_round_11')
$ErrorActionPreference='Continue';$PSNativeCommandUseErrorActionPreference=$false
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'));$evidence=Join-Path $repo 'evidence/phase085-acceptance';New-Item -ItemType Directory -Force -Path $evidence|Out-Null
$base="phase085_correction_$RunId";$migrationLog=Join-Path $evidence "$RunId-final-migration-chain.log"
function Assert-NewDatabase([string]$name){$found=(@(docker exec $ContainerName psql -X -At -U supabase_admin -d postgres -c "SELECT 1 FROM pg_database WHERE datname='$name';") -join '').Trim();if($LASTEXITCODE -ne 0){throw 'Cannot query local PostgreSQL database list.'};if($found){throw "Refusing to reuse database $name"}}
function Invoke-SqlFile([string]$database,[string]$relative,[string]$logPath){$file=Join-Path $repo $relative;$content=Get-Content -LiteralPath $file -Raw;$output=$content|docker exec -i $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d $database 2>&1;$code=$LASTEXITCODE;$entry="===== $database :: $relative :: exit $code =====`n$($output -join "`n")`n";Add-Content -LiteralPath $logPath -Value $entry -Encoding utf8;if($code -ne 0){throw "PostgreSQL acceptance failed: $relative (exit $code)"}}
function New-FinalClone([string]$suffix){$name="${base}_$suffix";Assert-NewDatabase $name;$out=docker exec $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d postgres -c "CREATE DATABASE $name TEMPLATE $base;" 2>&1;if($LASTEXITCODE -ne 0){throw "Could not clone final migration template: $name"};return $name}
Assert-NewDatabase $base
Set-Content -LiteralPath $migrationLog -Value "Fresh synthetic database; complete Phase 04-08.5 migration chain; template=$base; container=$ContainerName" -Encoding utf8
docker exec $ContainerName psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d postgres -c "CREATE DATABASE $base;" 2>&1|%{Add-Content -LiteralPath $migrationLog -Value $_};if($LASTEXITCODE -ne 0){throw 'Could not create final migration template database.'}
$migrations=@('tests/phase08/db-compat-bootstrap.sql','supabase/migrations/20261210000100_phase04_core.sql','supabase/migrations/20261210000200_phase05_storage_media.sql','supabase/migrations/20261210000300_phase06_auth_authorization.sql','tests/phase08/db-pre-migration-fixtures.sql','supabase/migrations/20261211000100_phase081_machine_dossier.sql','supabase/migrations/20261211000200_phase081_review_corrections.sql','supabase/migrations/20261211000300_phase081_authorized_dml_versions.sql','supabase/migrations/20261211000400_phase081_editor_preserve_machine_values.sql','supabase/migrations/20261211000500_phase082_categories_dynamic_specifications.sql','supabase/migrations/20261211000600_phase082_targeted_validation_feedback.sql','supabase/migrations/20261212000100_phase083_machine_gallery_management.sql','supabase/migrations/20261212000200_phase083_gallery_consistency_recovery.sql','tests/phase08/database-phase084-legacy-fixtures.sql','supabase/migrations/20261212000300_phase084_technical_documents.sql','supabase/migrations/20261212000400_phase084_final_corrections.sql','supabase/migrations/20261212000500_phase085_document_library.sql','supabase/migrations/20261212000600_phase085_final_corrections.sql')
foreach($migration in $migrations){Invoke-SqlFile $base $migration $migrationLog}
foreach($group in @(@{Suffix='p084';Files=@('tests/phase08/database-acceptance.sql','tests/phase08/database-phase084-acceptance.sql','tests/phase08/database-phase084-final-corrections.sql')},@{Suffix='p085';Files=@('tests/phase08/database-phase085-acceptance.sql','tests/phase08/database-phase085-final-corrections.sql')})){$db=New-FinalClone $group.Suffix;$log=Join-Path $evidence "$RunId-$($group.Suffix)-database.log";Set-Content -LiteralPath $log -Value "Fresh clone=$db from complete Phase 04-08.5 migration template=$base" -Encoding utf8;foreach($testFile in $group.Files){Invoke-SqlFile $db $testFile $log};Write-Output "PASS $($group.Suffix) database group log=$log"}
Write-Output "PASS final Phase 04-08.5 migration sequence log=$migrationLog"











