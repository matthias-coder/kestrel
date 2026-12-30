@echo off
title Kestrel
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Werkzeug\spielen.ps1" -Quelle "%~dp0Kestrel"
echo.
pause
