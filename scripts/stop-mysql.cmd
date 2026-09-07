@echo off
set "ROOT=%~dp0.."
for %%I in ("%ROOT%") do set "ROOT=%%~fI"
set "DEFAULTS=%ROOT%\.tools\mysql\my.ini"
set "MYSQLADMIN=%ROOT%\.tools\mysql\bin\mysqladmin.exe"

"%MYSQLADMIN%" --defaults-file="%DEFAULTS%" -u root shutdown >nul 2>&1
if %ERRORLEVEL%==0 (
  echo MySQL stopped.
) else (
  echo MySQL was not running, or shutdown failed.
)
