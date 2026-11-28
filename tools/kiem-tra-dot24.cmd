@echo off
setlocal
cd /d "%~dp0.."
where node >nul 2>&1 || (echo Can cai Node.js 22. & pause & exit /b 1)
node --version
node --check game.js || (echo Game JS loi. & pause & exit /b 1)
node --test functions\*.test.js
if errorlevel 1 (echo Kiem thu that bai. Khong deploy. & pause & exit /b 1)
echo Kiem thu cuc bo dat. Chua xac nhan Firebase online.
pause
