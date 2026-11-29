@echo off
rem e-Continuo: inicia o agente (vigia a pasta de entrada e envia os PDFs ao sistema).
rem Fica na mesma pasta do econtinuo.ps1 e do econtinuo.json.
title e-Continuo - agente
cd /d "%~dp0"
if not exist "%~dp0econtinuo.ps1" (
  echo Nao encontrei econtinuo.ps1 nesta pasta: %~dp0
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0econtinuo.ps1"
echo.
echo O agente parou. Veja o arquivo econtinuo.log nesta pasta.
pause
