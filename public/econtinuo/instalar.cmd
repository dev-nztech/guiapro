@echo off
rem e-Continuo: instala o agente para o usuario atual (sem privilegios de administrador).
setlocal
set "ORIGEM=%~dp0"
set "DESTINO=%LOCALAPPDATA%\eContinuo"

for %%F in (econtinuo.ps1 econtinuo.json iniciar.cmd) do (
  if not exist "%ORIGEM%%%F" (
    echo Falta o arquivo %%F na pasta %ORIGEM%
    echo Baixe os 4 arquivos da tela e-Continuo ^> Instalar agente para a mesma pasta.
    pause
    exit /b 1
  )
)

if not exist "%DESTINO%" mkdir "%DESTINO%"
copy /Y "%ORIGEM%econtinuo.ps1" "%DESTINO%\" >nul
copy /Y "%ORIGEM%iniciar.cmd" "%DESTINO%\" >nul
if not exist "%DESTINO%\econtinuo.json" copy /Y "%ORIGEM%econtinuo.json" "%DESTINO%\" >nul
if not exist "C:\eContinuo\Entrada" mkdir "C:\eContinuo\Entrada"
if not exist "C:\eContinuo\Documentos" mkdir "C:\eContinuo\Documentos"

echo.
echo Agente instalado em %DESTINO%
echo.
choice /C SN /M "Iniciar o agente junto com o Windows"
if errorlevel 2 goto config
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Startup')+'\e-Continuo.lnk'); $s.TargetPath='%DESTINO%\iniciar.cmd'; $s.WorkingDirectory='%DESTINO%'; $s.WindowStyle=7; $s.Save()"
echo Atalho criado na pasta Inicializar do Windows.

:config
echo.
echo Proximos passos:
echo  1. No Bloco de Notas que vai abrir, cole o token de escrita (Configuracoes ^> API)
echo     e confira servidor, pastaEntrada e pastaCopias. Salve e feche.
echo  2. Teste:  powershell -ExecutionPolicy Bypass -File "%DESTINO%\econtinuo.ps1" -Testar
echo  3. Inicie: "%DESTINO%\iniciar.cmd"
echo.
start "" explorer "%DESTINO%"
notepad "%DESTINO%\econtinuo.json"
pause
