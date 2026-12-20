@echo off
setlocal
cd /d "%~dp0.."

if not exist "midtier\.venv\Scripts\python.exe" (
    echo Creating Mid-Tier Python virtual environment...
    python -m venv midtier\.venv
    midtier\.venv\Scripts\python.exe -m pip install --upgrade pip
    midtier\.venv\Scripts\pip.exe install -r midtier\requirements.txt
)

echo Starting FintechDataLLC Mid-Tier REST API on http://127.0.0.1:8000 ...
echo Swagger API docs available at http://127.0.0.1:8000/docs
midtier\.venv\Scripts\python.exe midtier\run_midtier.py --host 0.0.0.0 --port 8000
endlocal
