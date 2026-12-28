@echo off
title Oahu rental finder
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed to run this site. Get it from https://nodejs.org and then try again.
  pause
  exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
