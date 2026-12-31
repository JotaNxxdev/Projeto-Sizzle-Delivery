@echo off
chcp 65001 >nul
title Robo de WhatsApp - Sizzle
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Falta instalar o Node.js. Baixe a versao LTS em https://nodejs.org e abra este arquivo de novo.
  pause
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Preencha o arquivo .env que vai abrir, salve, feche e abra este arquivo de novo.
  notepad ".env"
  exit /b 1
)

echo Preparando...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo Nao foi possivel preparar o robo. Confira a internet e tente de novo.
  pause
  exit /b 1
)

:loop
echo Robo ligado. Deixe esta janela aberta; fechar a janela desliga o robo.
call npm start
echo O robo parou. Ligando de novo em 10 segundos...
timeout /t 10 /nobreak >nul
goto loop
