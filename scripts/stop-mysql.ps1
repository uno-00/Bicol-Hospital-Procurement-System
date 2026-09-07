# Stop portable MySQL for BPMS local development
$Root = Split-Path -Parent $PSScriptRoot
$Defaults = Join-Path $Root ".tools\mysql\my.ini"
$Mysqladmin = Join-Path $Root ".tools\mysql\bin\mysqladmin.exe"

& $Mysqladmin --defaults-file=$Defaults -u root shutdown 2>$null
if ($LASTEXITCODE -eq 0) {
    Write-Host "MySQL stopped."
} else {
    Write-Host "MySQL was not running, or shutdown failed."
}
