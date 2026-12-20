@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)"
if errorlevel 1 (
  echo Instale o Node.js 24 ou superior em https://nodejs.org/
  goto end
)
if not exist "node_modules\@mlc-ai\web-llm\lib\index.js" (
  call npm ci
  if errorlevel 1 goto end
)
node server.mjs --open
:end
pause
