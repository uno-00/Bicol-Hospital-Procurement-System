# BPMS local tool bootstrap (session-only PATH)
# Usage: . .\scripts\dev-env.ps1

$Root = Split-Path -Parent $PSScriptRoot
$PhpDir = Join-Path $Root ".tools\php"
$MysqlBin = Join-Path $Root ".tools\mysql\bin"

if (-not (Test-Path (Join-Path $PhpDir "php.exe"))) {
    Write-Error "PHP not found at $PhpDir\php.exe"
    return
}
if (-not (Test-Path (Join-Path $MysqlBin "mysqld.exe"))) {
    Write-Error "MySQL not found at $MysqlBin\mysqld.exe"
    return
}

$env:Path = "$PhpDir;$MysqlBin;" + $env:Path
$env:BPMS_ROOT = $Root
$env:BPMS_MYSQL_DEFAULTS = Join-Path $Root ".tools\mysql\my.ini"

Write-Host "BPMS tools on PATH:"
Write-Host "  PHP:   $(php -v | Select-Object -First 1)"
Write-Host "  MySQL: $(mysql --version)"
Write-Host ""
Write-Host "MySQL defaults file: $env:BPMS_MYSQL_DEFAULTS"
Write-Host "Start MySQL:  . .\scripts\start-mysql.ps1"
Write-Host "Stop MySQL:   . .\scripts\stop-mysql.ps1"
