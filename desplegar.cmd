@echo off
rem desplegar.cmd -> rearma las demos, arma dist\ y publica el Worker "demos-berutti" (entorno produccion):
rem demos.beruttigroup.com con la sesion del hub y, mientras dura la migracion, la URL vieja de workers.dev con la clave.
rem Antes, una sola vez: npx wrangler login (ver README.md).
cd /d "%~dp0"
if not exist node_modules call npm install || exit /b 1
call npm test || exit /b 1
call npm run armar || exit /b 1
echo.
echo Listo para publicar demos-berutti (produccion). Ctrl+C para cancelar.
pause
call npx wrangler deploy --env produccion
