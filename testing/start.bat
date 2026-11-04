@echo off
setlocal EnableExtensions
rem The project folder is one level up from this testing folder.
cd /d "%~dp0.."
title BPMS - testing

if not exist "backend\vendor" (
  echo  Run testing\setup.bat first.
  pause
  exit /b 1
)

if exist ".tools\php\php.exe" set "PATH=%CD%\.tools\php;%CD%\.tools\mysql\bin;%PATH%"
if exist ".tools\mysql\bin\mysqld.exe" call scripts\start-mysql.cmd

rem Backend on the test database, with the local stand-ins for undecided rules.
set "DB_DATABASE=bpms_test"
set "AUDIT_DB_DATABASE=bpms_test"
set "STEP_UP_PROVIDER=password_reconfirm"
set "BID_KEY_CUSTODY=local_test"
set "MAIL_MAILER=log"
rem IRR deadline checks are shown, not enforced: testers run a whole procurement in an afternoon.
set "BPMS_IRR_DEADLINES=warn"
set "PHP_CLI_SERVER_WORKERS=4"

rem Frontend connected to that backend (instead of the sample data).
set "NEXT_PUBLIC_PLANNING_SOURCE=api"
set "NEXT_PUBLIC_BUDGET_SOURCE=api"
set "NEXT_PUBLIC_BUDGET_FY=2027"
set "NEXT_PUBLIC_PROCUREMENT_SOURCE=api"
set "API_PROXY_TARGET=http://127.0.0.1:8000"

start "BPMS backend (close to stop)" /D "%CD%\backend\public" cmd /k php -S 127.0.0.1:8000 ..\vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php
start "BPMS frontend (close to stop)" /D "%CD%\frontend" cmd /k npx next dev -p 3000 -H 127.0.0.1

echo.
echo  BPMS is starting in two windows (backend and frontend).
echo  The browser opens in about 20 seconds; the first page can take a minute to load.
echo.
echo  Sign in:   any directory account, password "password"
echo  Supplier codes (email verification, password reset): double-click testing\show-codes.bat
echo  To stop:   close the two BPMS windows.
echo  To reset:  run testing\setup.bat again.
echo.
timeout /t 20 /nobreak >nul
start "" "http://127.0.0.1:3000"
