@echo off
REM BPMS local tool bootstrap for Command Prompt
REM Usage: scripts\dev-env.cmd

set "ROOT=%~dp0.."
for %%I in ("%ROOT%") do set "ROOT=%%~fI"

set "PHP_DIR=%ROOT%\.tools\php"
set "MYSQL_BIN=%ROOT%\.tools\mysql\bin"

if not exist "%PHP_DIR%\php.exe" (
  echo PHP not found at %PHP_DIR%\php.exe
  exit /b 1
)
if not exist "%MYSQL_BIN%\mysqld.exe" (
  echo MySQL not found at %MYSQL_BIN%\mysqld.exe
  exit /b 1
)

set "PATH=%PHP_DIR%;%MYSQL_BIN%;%PATH%"
set "BPMS_ROOT=%ROOT%"
set "BPMS_MYSQL_DEFAULTS=%ROOT%\.tools\mysql\my.ini"

echo BPMS tools on PATH for this window:
php -v
mysql --version
echo.
echo Start MySQL:  scripts\start-mysql.cmd
echo Stop MySQL:   scripts\stop-mysql.cmd
echo Then:         cd backend ^&^& php artisan serve
