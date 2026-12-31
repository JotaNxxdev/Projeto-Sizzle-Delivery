@echo off
chcp 65001 >nul
title Conectar WhatsApp - Sizzle
cd /d "%~dp0"
if not exist ".env" (
  echo Abra primeiro o arquivo iniciar-robo.bat para configurar o robo.
  pause
  exit /b 1
)
echo Feche a janela do robo antes de continuar, se ela estiver aberta.
set /p LOJA="Cole o codigo da loja e aperte Enter: "
call npm run connect -- %LOJA%
pause
