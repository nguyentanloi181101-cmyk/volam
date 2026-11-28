@echo off
setlocal
cd /d "%~dp0"
echo Xoa nen dau cu - chi chay sau khi giai nen va dong game.
if not exist "asset-bin\giao-dien--nen-dau--3dba43d91d196599306b.bin" goto fail
if not exist "asset-bin\giao-dien--root--940d1465a5310abbe043.bin" goto fail
if not exist "asset-bin\index.json" goto fail
if not exist "asset-bin\native-index.json" goto fail
if not exist "game.js" goto fail
if not exist "index.html" goto fail
powershell -NoProfile -Command "if (-not [IO.File]::ReadAllText('game.js').Contains('nen-dau-trang-vang.webp')) { exit 1 }" >nul 2>&1 || goto fail
powershell -NoProfile -Command "if (-not [IO.File]::ReadAllText('asset-bin\native-index.json').Contains('asset-bin/giao-dien--nen-dau--3dba43d91d196599306b.bin')) { exit 1 }" >nul 2>&1 || goto fail
powershell -NoProfile -Command "if (-not [IO.File]::ReadAllText('asset-bin\native-index.json').Contains('asset-bin/giao-dien--root--940d1465a5310abbe043.bin')) { exit 1 }" >nul 2>&1 || goto fail
if exist "asset-bin\giao-dien--nen-dau--0062643505a644b6eb75.bin" del /q "asset-bin\giao-dien--nen-dau--0062643505a644b6eb75.bin"
if exist "asset-bin\giao-dien--nen-dau--0062643505a644b6eb75.bin" goto deletefail
if exist "asset-bin\giao-dien--nen-dau.bin" del /q "asset-bin\giao-dien--nen-dau.bin"
if exist "asset-bin\giao-dien--nen-dau.bin" goto deletefail
if exist "asset-bin\giao-dien--root.bin" del /q "asset-bin\giao-dien--root.bin"
if exist "asset-bin\giao-dien--root.bin" goto deletefail
if exist "giao-dien\battle-bg.png" del /q "giao-dien\battle-bg.png"
if exist "giao-dien\battle-bg.png" goto deletefail
if exist "giao-dien\battle-bg.webp" del /q "giao-dien\battle-bg.webp"
if exist "giao-dien\battle-bg.webp" goto deletefail
if exist "giao-dien\nen-dau\battle-bg.png" del /q "giao-dien\nen-dau\battle-bg.png"
if exist "giao-dien\nen-dau\battle-bg.png" goto deletefail
if exist "giao-dien\nen-dau\battle-bg.webp" del /q "giao-dien\nen-dau\battle-bg.webp"
if exist "giao-dien\nen-dau\battle-bg.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau1.png" del /q "giao-dien\nen-dau\nen-dau1.png"
if exist "giao-dien\nen-dau\nen-dau1.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau1.webp" del /q "giao-dien\nen-dau\nen-dau1.webp"
if exist "giao-dien\nen-dau\nen-dau1.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau10.png" del /q "giao-dien\nen-dau\nen-dau10.png"
if exist "giao-dien\nen-dau\nen-dau10.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau10.webp" del /q "giao-dien\nen-dau\nen-dau10.webp"
if exist "giao-dien\nen-dau\nen-dau10.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau11.png" del /q "giao-dien\nen-dau\nen-dau11.png"
if exist "giao-dien\nen-dau\nen-dau11.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau11.webp" del /q "giao-dien\nen-dau\nen-dau11.webp"
if exist "giao-dien\nen-dau\nen-dau11.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau12.png" del /q "giao-dien\nen-dau\nen-dau12.png"
if exist "giao-dien\nen-dau\nen-dau12.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau12.webp" del /q "giao-dien\nen-dau\nen-dau12.webp"
if exist "giao-dien\nen-dau\nen-dau12.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau13.png" del /q "giao-dien\nen-dau\nen-dau13.png"
if exist "giao-dien\nen-dau\nen-dau13.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau13.webp" del /q "giao-dien\nen-dau\nen-dau13.webp"
if exist "giao-dien\nen-dau\nen-dau13.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau14.png" del /q "giao-dien\nen-dau\nen-dau14.png"
if exist "giao-dien\nen-dau\nen-dau14.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau14.webp" del /q "giao-dien\nen-dau\nen-dau14.webp"
if exist "giao-dien\nen-dau\nen-dau14.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau15.png" del /q "giao-dien\nen-dau\nen-dau15.png"
if exist "giao-dien\nen-dau\nen-dau15.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau15.webp" del /q "giao-dien\nen-dau\nen-dau15.webp"
if exist "giao-dien\nen-dau\nen-dau15.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau16.png" del /q "giao-dien\nen-dau\nen-dau16.png"
if exist "giao-dien\nen-dau\nen-dau16.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau16.webp" del /q "giao-dien\nen-dau\nen-dau16.webp"
if exist "giao-dien\nen-dau\nen-dau16.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau17.webp" del /q "giao-dien\nen-dau\nen-dau17.webp"
if exist "giao-dien\nen-dau\nen-dau17.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau2.png" del /q "giao-dien\nen-dau\nen-dau2.png"
if exist "giao-dien\nen-dau\nen-dau2.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau2.webp" del /q "giao-dien\nen-dau\nen-dau2.webp"
if exist "giao-dien\nen-dau\nen-dau2.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau3.png" del /q "giao-dien\nen-dau\nen-dau3.png"
if exist "giao-dien\nen-dau\nen-dau3.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau3.webp" del /q "giao-dien\nen-dau\nen-dau3.webp"
if exist "giao-dien\nen-dau\nen-dau3.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau4.png" del /q "giao-dien\nen-dau\nen-dau4.png"
if exist "giao-dien\nen-dau\nen-dau4.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau4.webp" del /q "giao-dien\nen-dau\nen-dau4.webp"
if exist "giao-dien\nen-dau\nen-dau4.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau5.png" del /q "giao-dien\nen-dau\nen-dau5.png"
if exist "giao-dien\nen-dau\nen-dau5.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau5.webp" del /q "giao-dien\nen-dau\nen-dau5.webp"
if exist "giao-dien\nen-dau\nen-dau5.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau6.png" del /q "giao-dien\nen-dau\nen-dau6.png"
if exist "giao-dien\nen-dau\nen-dau6.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau6.webp" del /q "giao-dien\nen-dau\nen-dau6.webp"
if exist "giao-dien\nen-dau\nen-dau6.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau7.png" del /q "giao-dien\nen-dau\nen-dau7.png"
if exist "giao-dien\nen-dau\nen-dau7.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau7.webp" del /q "giao-dien\nen-dau\nen-dau7.webp"
if exist "giao-dien\nen-dau\nen-dau7.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau8.webp" del /q "giao-dien\nen-dau\nen-dau8.webp"
if exist "giao-dien\nen-dau\nen-dau8.webp" goto deletefail
if exist "giao-dien\nen-dau\nen-dau9.png" del /q "giao-dien\nen-dau\nen-dau9.png"
if exist "giao-dien\nen-dau\nen-dau9.png" goto deletefail
if exist "giao-dien\nen-dau\nen-dau9.webp" del /q "giao-dien\nen-dau\nen-dau9.webp"
if exist "giao-dien\nen-dau\nen-dau9.webp" goto deletefail
echo Da don cac tep nen cu da biet.
pause
exit /b 0
:fail
echo Thieu file cap nhat moi. Khong xoa gi.
pause
exit /b 1
:deletefail
echo Mot tep cu chua xoa duoc. Dong game, kiem tra quyen va chay lai.
pause
exit /b 2
