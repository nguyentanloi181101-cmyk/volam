@echo off
setlocal
cd /d "%~dp0.."
set /p "KIND=Nhap giao-dien hoac giang-ho: "
if not defined KIND goto end
set /p "SRC=Nhap duong dan thu muc anh moi (giu dung thu muc con): "
if not defined SRC goto end
set "SRC=%SRC:"=%"
py -3 "%~dp0dong-goi-giao-dien.py" "%KIND%" --root "%~dp0.." --source "%SRC%"
:end
pause
