@echo off
rem Runs Kamen Rider Hub for Windows from the source code (needs Python 3.10+ from python.org).
cd /d "%~dp0.."
py -m pip install --quiet -r windows\requirements.txt || (echo Could not install pywebview. Is Python installed? & pause & exit /b 1)
start "" pyw mediahub_windows.py
