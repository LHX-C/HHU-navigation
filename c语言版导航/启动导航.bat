@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
if errorlevel 1 exit /b 1
"runtime\python.exe" -B app.py %*
set "NAV_EXIT=%ERRORLEVEL%"
if not "%NAV_EXIT%"=="0" pause
popd
exit /b %NAV_EXIT%
