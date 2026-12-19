@echo off
cd /d "%~dp0"
echo Open http://127.0.0.1:8094 in Chrome. Press Ctrl+C here to stop.
uv run --offline --no-project --python 3.12 -m http.server 8094 --bind 127.0.0.1 --directory "%CD%"
pause
