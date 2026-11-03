@echo off
setlocal EnableExtensions
rem The project folder is one level up from this testing folder.
cd /d "%~dp0.."
title BPMS - update the test database

echo.
echo  BPMS testing update
echo  ===================
echo  Brings the test database "bpms_test" up to date after a git pull,
echo  WITHOUT erasing your test records (Batch 1 stays). Close the two BPMS
echo  windows first, then run this, then testing\start.bat.
echo.

if not exist "backend\vendor" (
  echo  Run testing\setup.bat first.
  pause
  exit /b 1
)

if exist ".tools\php\php.exe" set "PATH=%CD%\.tools\php;%CD%\.tools\mysql\bin;%PATH%"
if exist ".tools\mysql\bin\mysqld.exe" call scripts\start-mysql.cmd

set "DB_DATABASE=bpms_test"
set "AUDIT_DB_DATABASE=bpms_test"

cd backend
call composer install --no-interaction || goto :fail
php artisan config:clear >nul

echo.
echo [1/2] New tables, columns and permissions
php artisan migrate --force || goto :fail

echo.
echo [2/2] Rules from the IRR of RA 12009 (replace the matching test entries)
php artisan bpms:load-irr-rules --actor=l.mercado@bpms.local || goto :fail

cd ..\frontend
call npm install --no-fund --no-audit || goto :fail
cd ..

echo.
echo  Done. Start BPMS with testing\start.bat.
pause
exit /b 0

:fail
echo.
echo  The update stopped with an error (shown above). Nothing was erased.
pause
exit /b 1
