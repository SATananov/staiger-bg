$ErrorActionPreference='Continue'
$root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$container='staiger-bg-phase082-disposable-20261211'
$base='phase086_template_20261211_086_final_01'
$cases=@(
 @{Name='phase081-aggregate-race'; Script='database-concurrency-race.ps1'; Database="${base}_p081"},
 @{Name='phase081-media-correction-race'; Script='database-correction-media-race.ps1'; Database="${base}_corr"},
 @{Name='phase082-specification-race'; Script='database-phase082-specification-race.ps1'; Database="${base}_p082_editor"}
)
$failed=@()
foreach($case in $cases){
 $scriptPath=Join-Path $PSScriptRoot $case.Script
 $log=Join-Path $root "evidence/phase086-local/phase086-$($case.Name)-20261211_01.log"
 try { $output=& $scriptPath -ContainerName $container -DatabaseName $case.Database 2>&1; $code=0 }
 catch { $output=@($_ | Out-String); $code=1 }
 $body="script=$($case.Script) database=$($case.Database) exit=$code`n$($output -join "`n")"
 Set-Content -LiteralPath $log -Value $body -Encoding utf8
 if($code -ne 0){$failed+=$case.Name}else{Write-Output "PASS $($case.Name) log=$log"}
}
if($failed.Count){throw "Concurrency failures: $($failed -join ', ')"}
