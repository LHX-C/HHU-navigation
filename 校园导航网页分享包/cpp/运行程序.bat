@echo off
chcp 65001 >nul
where g++ >nul 2>nul
if errorlevel 1 (
    echo 找不到 g++。请安装 MinGW-w64，或用 C++17 IDE 打开 main.cpp。
    pause
    exit /b 1
)
g++ -std=c++17 -O2 -Wall -Wextra main.cpp -o campus-nav.exe
if errorlevel 1 (
    echo 编译失败。
    pause
    exit /b 1
)
campus-nav.exe
pause
