@echo off
REM BPMS backup + restore rehearsal (portable MySQL)
REM Usage: scripts\backup-rehearsal.cmd

set "ROOT=%~dp0.."
for %%I in ("%ROOT%") do set "ROOT=%%~fI"
set "PATH=%ROOT%\.tools\php;%ROOT%\.tools\mysql\bin;%PATH%"

powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\backup-rehearsal.ps1"
exit /b %ERRORLEVEL%
