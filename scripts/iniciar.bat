@echo off
REM Turbine Hub - inicia o servidor neste computador (Windows)
cd /d "%~dp0"
echo.
echo  TURBINE HUB
echo  -------------------------------------------
echo  Neste PC:            http://127.0.0.1:8090
echo  Colegas no mesmo Wi-Fi: http://SEU-IP:8090  (veja o IP com o comando ipconfig)
echo  Painel admin:        http://127.0.0.1:8090/_/
echo  Para parar: feche esta janela.
echo.
start "" http://127.0.0.1:8090/_/
pocketbase.exe serve --http=0.0.0.0:8090
pause
