@echo off
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo npm est introuvable. Installez Node.js puis relancez ce fichier.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Dependances absentes. Ouvrez un terminal dans ce dossier et lancez npm install.
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference = 'Stop'; $client = New-Object System.Net.Sockets.TcpClient; try { $client.Connect('127.0.0.1', 3001); $client.Close() } catch { $client.Close(); exit 1 }; try { $server = Invoke-RestMethod 'http://127.0.0.1:3001/api/security-health' -TimeoutSec 2; if ($server.mode -eq 'production' -and $server.host -eq '127.0.0.1') { exit 0 }; exit 2 } catch { exit 2 }" >nul 2>nul
if errorlevel 2 (
  echo Un serveur non securise ou non reconnu utilise deja le port 3001.
  echo Fermez sa fenetre puis relancez start.bat.
  pause
  exit /b 1
)

if errorlevel 1 (
  set "NODE_ENV=production"
  set "APP_HOST=127.0.0.1"

  echo Construction de la version de production...
  call npm run build
  if errorlevel 1 (
    echo La construction a echoue. Consultez les erreurs ci-dessus.
    pause
    exit /b 1
  )

  start "Mission Manager - serveur" /min cmd /k "cd /d ""%~dp0"" && npm run start"

  powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$deadline = (Get-Date).AddSeconds(60); while ((Get-Date) -lt $deadline) { try { $server = Invoke-RestMethod 'http://127.0.0.1:3001/api/security-health' -TimeoutSec 2; if ($server.mode -eq 'production' -and $server.host -eq '127.0.0.1') { exit 0 } } catch { Start-Sleep -Seconds 1 } }; exit 1"
  if errorlevel 1 (
    echo Le serveur securise ne repond pas sur le port 3001. Verifiez sa fenetre.
    pause
    exit /b 1
  )
)

start "" "http://localhost:3001"
