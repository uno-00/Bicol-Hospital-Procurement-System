# Start portable MySQL for BPMS local development
$Root = Split-Path -Parent $PSScriptRoot
$Defaults = Join-Path $Root ".tools\mysql\my.ini"
$Mysqld = Join-Path $Root ".tools\mysql\bin\mysqld.exe"
$Mysqladmin = Join-Path $Root ".tools\mysql\bin\mysqladmin.exe"

if (-not (Test-Path $Mysqld)) {
    Write-Error "mysqld.exe not found"
    exit 1
}

& $Mysqladmin --defaults-file=$Defaults -u root ping 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Host "MySQL is already running."
    exit 0
}

Start-Process -FilePath $Mysqld -ArgumentList "--defaults-file=$Defaults","--console" -WindowStyle Hidden
Start-Sleep -Seconds 3

& $Mysqladmin --defaults-file=$Defaults -u root ping 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Host "MySQL started."
} else {
    Write-Error "MySQL failed to start. Check .tools\mysql\data for errors."
    exit 1
}
