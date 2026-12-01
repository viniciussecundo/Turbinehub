@echo off
chcp 65001 >nul
REM Turbine Hub - inicia o servidor neste computador (Windows)
cd /d "%~dp0"
if exist "config.bat" call "config.bat"

if exist "pb_data\data.db" goto iniciar
echo.
echo  PRIMEIRA VEZ: crie o login do DONO do sistema (superusuario).
echo  Ele serve para entrar no painel /_/ e cadastrar a equipe.
echo.
:pedir
set /p ADMIN_EMAIL=  E-mail: 
set /p ADMIN_SENHA=  Senha (minimo 10 caracteres): 
pocketbase.exe superuser upsert "%ADMIN_EMAIL%" "%ADMIN_SENHA%"
if errorlevel 1 (
  echo  Nao deu certo. Confira o e-mail e use uma senha com 10+ caracteres.
  goto pedir
)

:iniciar
echo.
echo  TURBINE HUB rodando
echo  -------------------------------------------
echo  App:            http://localhost:8090
echo  Painel admin:   http://localhost:8090/_/
echo  Obs.: o login Google so funciona em http://localhost (este PC)
echo        ou no servidor com dominio https.
echo  Para desligar, feche esta janela.
echo.
start "" http://localhost:8090
pocketbase.exe serve --http=0.0.0.0:8090
pause
