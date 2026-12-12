@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 or newer from https://nodejs.org/ & pause & exit /b 1)
node server.mjs --demo
pause
