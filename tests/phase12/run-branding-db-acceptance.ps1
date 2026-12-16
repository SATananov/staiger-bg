param([string]$Image='public.ecr.aws/supabase/postgres:17.12.0.006')
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$false
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$container="staiger-m12-1-synthetic-$PID"
$database="m12_1_synthetic_$PID"
$running=$false

function Invoke-PsqlFile([string]$db,[string]$relative) {
  $file=Join-Path $repo $relative
  $sql=Get-Content -LiteralPath $file -Raw
  $output=$sql | docker exec -i $container psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d $db 2>&1
  $code=$LASTEXITCODE
  if($code -ne 0) {
    $tail=@($output | Select-Object -Last 35) -join "`n"
    throw "Synthetic PostgreSQL acceptance failed at $relative (exit $code):`n$tail"
  }
}

try {
  docker run --detach --name $container -e POSTGRES_HOST_AUTH_METHOD=trust $Image | Out-Null
  if($LASTEXITCODE -ne 0) { throw 'Could not start isolated synthetic Supabase PostgreSQL container.' }
  $running=$true
  $ready=$false
  for($attempt=0;$attempt -lt 60;$attempt++) {
    $startupLog=@(docker logs $container 2>&1)
    $readyMarkers=@($startupLog | Select-String 'database system is ready to accept connections').Count
    $bootstrapFinished=@($startupLog | Select-String 'waiting for server to shut down').Count -gt 0
    if($readyMarkers -ge 2 -and $bootstrapFinished) {
      docker exec $container pg_isready -U supabase_admin -d postgres *> $null
      if($LASTEXITCODE -eq 0) { $ready=$true; break }
    }
    Start-Sleep -Seconds 1
  }
  if(-not $ready) { throw 'Synthetic PostgreSQL did not become ready.' }

  docker exec $container psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d postgres -c "CREATE DATABASE $database;" | Out-Null
  if($LASTEXITCODE -ne 0) { throw 'Could not create isolated synthetic test database.' }
  $ledgerBootstrap='CREATE SCHEMA supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations(version text PRIMARY KEY,name text NOT NULL,statements text[] NOT NULL);'
  docker exec $container psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d $database -c $ledgerBootstrap | Out-Null
  if($LASTEXITCODE -ne 0) { throw 'Could not initialize the disposable migration ledger.' }

  $chain=@(
    'tests/phase08/db-compat-bootstrap.sql',
    'supabase/migrations/20261210000100_phase04_core.sql',
    'supabase/migrations/20261210000200_phase05_storage_media.sql',
    'supabase/migrations/20261210000300_phase06_auth_authorization.sql',
    'tests/phase08/db-pre-migration-fixtures.sql',
    'supabase/migrations/20261211000100_phase081_machine_dossier.sql',
    'supabase/migrations/20261211000200_phase081_review_corrections.sql',
    'supabase/migrations/20261211000300_phase081_authorized_dml_versions.sql',
    'supabase/migrations/20261211000400_phase081_editor_preserve_machine_values.sql',
    'supabase/migrations/20261211000500_phase082_categories_dynamic_specifications.sql',
    'supabase/migrations/20261211000600_phase082_targeted_validation_feedback.sql',
    'supabase/migrations/20261212000100_phase083_machine_gallery_management.sql',
    'supabase/migrations/20261212000200_phase083_gallery_consistency_recovery.sql',
    'tests/phase08/database-phase084-legacy-fixtures.sql',
    'supabase/migrations/20261212000300_phase084_technical_documents.sql',
    'supabase/migrations/20261212000400_phase084_final_corrections.sql',
    'supabase/migrations/20261212000500_phase085_document_library.sql',
    'supabase/migrations/20261212000600_phase085_final_corrections.sql',
    'supabase/migrations/20261212000700_phase086_document_intelligence.sql',
    'supabase/migrations/20261212000800_phase086_foundation_corrections.sql',
    'supabase/migrations/20261213000100_phase10_legacy_import_pilot.sql',
    'supabase/migrations/20261213000200_phase10_legacy_import_lookup_fix.sql',
    'supabase/migrations/20261213000300_phase10_legacy_unresolved_specifications.sql',
    'supabase/migrations/20261213000400_m11_machine_source_evidence.sql',
    'supabase/migrations/20261213000500_m12_1_media_studio_branding.sql'
  )
  foreach($file in $chain) { Invoke-PsqlFile $database $file }
  Invoke-PsqlFile $database 'tests/phase12/branding-db-acceptance.sql'
  $ledger=docker exec $container psql -X -At -U supabase_admin -d $database -c "SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version='20261213000500';"
  if($LASTEXITCODE -ne 0 -or (@($ledger) -join '').Trim() -ne '1') { throw 'Synthetic ledger does not contain exactly one row for 20261213000500.' }
  Write-Output "PASS full migration chain: stable Phase 04–11 migrations plus 20261213000500 on isolated PostgreSQL 17."
  Write-Output 'PASS reserve, completion, idempotency, multi-settings identity, recovery, authorization, exact previews, and privacy assertions.'
} catch {
  if($running) {
    Write-Output 'Disposable PostgreSQL container logs (sanitized; no application credentials are configured):'
    docker logs $container 2>&1 | Select-Object -Last 80 | Write-Output
    docker inspect $container --format 'state={{.State.Status}} oom={{.State.OOMKilled}} exit={{.State.ExitCode}}' 2>&1 | Write-Output
  }
  throw
} finally {
  if($running) {
    docker stop $container | Out-Null
    if($LASTEXITCODE -ne 0) { throw 'Could not stop the dedicated temporary synthetic database container.' }
    docker rm $container | Out-Null
  }
}
