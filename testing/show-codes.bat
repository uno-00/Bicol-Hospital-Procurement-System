@echo off
rem Shows the latest email codes (supplier verification and password resets, staff password resets). Locally, BPMS writes its emails to the backend log instead of sending them.
cd /d "%~dp0.."
title BPMS - supplier codes
if not exist "backend\storage\logs\laravel.log" (
  echo  No emails yet. Register a supplier or request a password reset first.
  pause
  exit /b 0
)
powershell -NoProfile -Command ^
  "$log = (Get-Content -Raw 'backend\storage\logs\laravel.log') -replace '=\r?\n', '';" ^
  "$found = [regex]::Matches($log, 'To: (\S+)(?:(?!To: )[\s\S])*?(Use this code[^:]*): ([A-Za-z0-9]{48})');" ^
  "if ($found.Count -eq 0) { 'No codes found yet.' } else { $found | Select-Object -Last 8 | ForEach-Object { '{0}  {1}' -f $_.Groups[1].Value, $_.Groups[2].Value; '    ' + $_.Groups[3].Value; '' } }"
echo.
pause
