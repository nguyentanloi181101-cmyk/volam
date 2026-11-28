@echo off
cd /d "%~dp0.."
where node >nul 2>&1 || (echo Can cai Node.js de chay kiem tra. & pause & exit /b 1)
node tests\test-dot33.cjs
if errorlevel 1 (pause & exit /b 1)
node tools\kiem-tra-tai-nguyen.cjs
set RC=%ERRORLEVEL%
pause
exit /b %RC%
