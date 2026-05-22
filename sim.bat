@echo off
chcp 65001 >nul
cd /d %~dp0

set "QSIM=F:\QuestaSim\win64"
if exist "%QSIM%\vsim.exe" (
    set "PATH=%QSIM%;%PATH%"
    echo QuestaSim: %QSIM%
) else (
    echo [WARNING] %QSIM%\vsim.exe not found, trying PATH...
)

vsim -do run_sim.do
