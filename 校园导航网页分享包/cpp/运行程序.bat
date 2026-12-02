@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
if errorlevel 1 exit /b 1

where g++ >nul 2>nul
if not errorlevel 1 goto gcc

where cl.exe >nul 2>nul
if not errorlevel 1 goto msvc

set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" goto missing
for /f "usebackq delims=" %%I in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do (
    set "VS_ROOT=%%I"
)
if not defined VS_ROOT goto missing
call "%VS_ROOT%\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 goto missing
goto msvc

:gcc
g++ -std=c++17 -O2 -Wall -Wextra main.cpp -o campus-nav.exe
if errorlevel 1 goto failed
goto run

:msvc
cl.exe /nologo /std:c++17 /utf-8 /EHsc /W4 /O2 /MT /Fo:campus-nav.obj /Fe:campus-nav.exe main.cpp
if errorlevel 1 goto failed
goto run

:missing
echo 找不到可用的 C++17 编译器。请安装 MinGW-w64 或 Visual Studio 的 C++ 桌面开发工具。
goto finish_error

:failed
echo 编译失败。

:finish_error
pause
popd
exit /b 1

:run
campus-nav.exe
set "CAMPUS_NAV_EXIT=%ERRORLEVEL%"
pause
popd
exit /b %CAMPUS_NAV_EXIT%
