@echo off
set "ROOT=%~dp0.."
for %%I in ("%ROOT%") do set "ROOT=%%~fI"
set "DEFAULTS=%ROOT%\.tools\mysql\my.ini"
set "MYSQLD=%ROOT%\.tools\mysql\bin\mysqld.exe"
set "MYSQLADMIN=%ROOT%\.tools\mysql\bin\mysqladmin.exe"

"%MYSQLADMIN%" --defaults-file="%DEFAULTS%" -u root ping >nul 2>&1
if %ERRORLEVEL%==0 (
  echo MySQL is already running.
  exit /b 0
)

start "" /B "%MYSQLD%" --defaults-file="%DEFAULTS%" --console
timeout /t 3 /nobreak >nul

"%MYSQLADMIN%" --defaults-file="%DEFAULTS%" -u root ping >nul 2>&1
if %ERRORLEVEL%==0 (
  echo MySQL started.
) else (
  echo MySQL failed to start.
  exit /b 1
)
