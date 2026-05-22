@echo off
chcp 65001 >nul
cd /d %~dp0

:: Check Python
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Python 3 not found. Please install Python 3 and add it to PATH.
    echo Download: https://www.python.org/downloads/
    pause
    exit /b 1
)

python verilog_sim_gui.py
pause
