@echo off
cd /d "%~dp0"
uv run --no-project --python 3.12 serve.py
pause
