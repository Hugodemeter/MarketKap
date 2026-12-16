@echo off
title MarketKap
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Installez la version LTS depuis https://nodejs.org puis relancez ce fichier.
  start "" https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules (
  echo Premiere utilisation : installation en cours, 1 a 2 minutes...
  call npm install
  if errorlevel 1 ( pause & exit /b 1 )
)
echo.
echo L'application s'ouvre dans votre navigateur : http://localhost:3000
echo Pour l'arreter, fermez cette fenetre.
start "" cmd /c "timeout /t 8 >nul & start http://localhost:3000"
call npm run dev
pause
