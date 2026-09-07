# BPMS database backup and restore rehearsal
#
# Creates a mysqldump of the bpms database, verifies the dump, restores into
# bpms_restore_rehearsal, and compares table counts. Requires portable MySQL
# from scripts\dev-env.cmd and a running mysqld instance.
#
# Usage (cmd):
#   scripts\dev-env.cmd
#   scripts\backup-rehearsal.cmd

param(
    [string]$Database = 'bpms',
    [string]$RestoreDatabase = 'bpms_restore_rehearsal'
)

$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$BackupDir = Join-Path $Root '.backups'
$Timestamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$DumpFile = Join-Path $BackupDir "${Database}_${Timestamp}.sql"

$MysqlBin = Join-Path $Root '.tools\mysql\bin'
$Mysqldump = Join-Path $MysqlBin 'mysqldump.exe'
$Mysql = Join-Path $MysqlBin 'mysql.exe'

if (-not (Test-Path $Mysqldump)) {
    Write-Error "mysqldump not found at $Mysqldump. Run scripts\dev-env.cmd setup first."
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

Write-Host "Creating backup of [$Database] -> $DumpFile"
& $Mysqldump --defaults-file="$Root\.tools\mysql\my.ini" --single-transaction --routines --triggers $Database | Set-Content -Encoding utf8 $DumpFile

if (-not (Test-Path $DumpFile) -or (Get-Item $DumpFile).Length -lt 128) {
    Write-Error 'Backup file is missing or too small.'
}

Write-Host 'Backup size:' (Get-Item $DumpFile).Length 'bytes'

Write-Host "Preparing restore database [$RestoreDatabase]"
& $Mysql --defaults-file="$Root\.tools\mysql\my.ini" -e "DROP DATABASE IF EXISTS ``$RestoreDatabase``; CREATE DATABASE ``$RestoreDatabase`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

Write-Host 'Restoring backup into rehearsal database'
Get-Content $DumpFile | & $Mysql --defaults-file="$Root\.tools\mysql\my.ini" $RestoreDatabase

$SourceCount = (& $Mysql --defaults-file="$Root\.tools\mysql\my.ini" -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '$Database';").Trim()
$RestoreCount = (& $Mysql --defaults-file="$Root\.tools\mysql\my.ini" -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '$RestoreDatabase';").Trim()

Write-Host "Tables in $Database : $SourceCount"
Write-Host "Tables in $RestoreDatabase : $RestoreCount"

if ($SourceCount -ne $RestoreCount) {
    Write-Error 'Restore rehearsal failed: table counts differ.'
}

Write-Host 'Backup and restore rehearsal completed successfully.'
