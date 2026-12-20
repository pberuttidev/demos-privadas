@echo off
rem desplegar.cmd -> rearma las demos, arma dist\ y publica el Worker "demos-berutti".
rem Lo corre Pablo a mano. Antes, una sola vez: npx wrangler login y los 3 secrets (ver README.md).
cd /d "%~dp0"
if not exist node_modules call npm install || exit /b 1
call npm run armar || exit /b 1
echo.
echo Listo para publicar demos-berutti. Ctrl+C para cancelar.
pause
call npx wrangler deploy
