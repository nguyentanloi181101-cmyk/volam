@echo off
setlocal
cd /d "%~dp0.."
set /p "SLUG=Nhap ten thu muc tuong (vd au-co): "
if not defined SLUG goto end
set /p "SRC=Nhap duong dan thu muc anh va am thanh moi: "
if not defined SRC goto end
set "SRC=%SRC:"=%"
py -3 "%~dp0dong-goi-tuong.py" "%SLUG%" --root "%~dp0.." --source "%SRC%"
:end
pause
