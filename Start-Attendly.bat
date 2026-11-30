@echo off
cd /d "%~dp0"
title Attendly - Simple QR Attendance
node scripts\start-internet.js
if errorlevel 1 (
  echo.
  echo Attendly exited with an error.
  pause
)
