@echo off
setlocal EnableExtensions
rem The project folder is one level up from this testing folder.
cd /d "%~dp0.."
title BPMS - testing setup

echo.
echo  BPMS testing setup
echo  ==================
echo  This installs the packages and prepares the test database "bpms_test"
echo  with the directory accounts and the labelled test rules.
echo  Run it again any time to reset bpms_test to a clean start.
echo  Your own "bpms" database is not touched.
echo.

rem Use the portable PHP and MySQL in .tools when they are there.
if exist ".tools\php\php.exe" set "PATH=%CD%\.tools\php;%CD%\.tools\mysql\bin;%PATH%"

call :need php "PHP 8.4 or newer (https://windows.php.net/download)" || goto :fail
call :need composer "Composer (https://getcomposer.org/download/)" || goto :fail
call :need node "Node.js 20 or newer (https://nodejs.org)" || goto :fail
call :need npm "npm (comes with Node.js)" || goto :fail

choice /m "Reset bpms_test and continue"
if errorlevel 2 goto :eof

if exist ".tools\mysql\bin\mysqld.exe" call scripts\start-mysql.cmd

echo.
echo [1/5] Backend packages
cd backend
if not exist ".env" (
  copy /y ".env.example" ".env" >nul
  php artisan key:generate --force || goto :fail
)
call composer install --no-interaction || goto :fail
php artisan config:clear >nul

set "DB_DATABASE=bpms_test"
set "AUDIT_DB_DATABASE=bpms_test"

echo.
echo [2/5] Test database
php artisan bpms:create-test-database bpms_test || goto :fail

echo.
echo [3/5] Tables, directory accounts and roles (this takes a minute)
php artisan migrate:fresh --seed --force || goto :fail

echo.
echo [4/5] Rules: the IRR of RA 12009, then stand-ins until BRHMC answers (labelled "test entry")
php artisan bpms:load-irr-rules --actor=l.mercado@bpms.local || goto :fail
php artisan bpms:load-test-rules || goto :fail

echo.
echo [5/5] Frontend packages
cd ..\frontend
call npm install --no-fund --no-audit || goto :fail
cd ..

echo.
echo  Done. Double-click testing\start.bat to run BPMS.
echo.
pause
goto :eof

:need
rem No brackets here: the install hints contain some, and they would end an if (...) block.
where %1 >nul 2>&1 && exit /b 0
echo  Missing: %~2
exit /b 1

:fail
echo.
echo  Setup stopped. Read the message above, fix it, and run testing\setup.bat again.
echo.
pause
exit /b 1
