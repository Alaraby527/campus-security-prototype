@echo off
cd /d "%~dp0"
set "PYEXE=D:\campus_safety_demo_env\venv\Scripts\python.exe"
if not exist "%PYEXE%" set "PYEXE=python"
"%PYEXE%" server.py
pause
