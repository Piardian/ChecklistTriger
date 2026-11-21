@echo off
chcp 65001 > nul
title ChecklistTrigger - SMC Trading Engine
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$p = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*swing-bos-core\dist\server\index.js*' }; if ($p) { exit 10 } else { exit 0 }"
if errorlevel 10 (
  echo ChecklistTrigger zaten normal Begonya altinda calisiyor. Ikinci kopya acilmadi.
  exit /b 0
)
if exist data\runtime.lock del /f /q data\runtime.lock
set PORT=3000
node dist/server/index.js
