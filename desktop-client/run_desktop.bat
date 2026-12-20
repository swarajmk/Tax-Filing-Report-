@echo off
setlocal
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo Creating Windows Desktop Client virtual environment...
    python -m venv .venv
    .venv\Scripts\python.exe -m pip install --upgrade pip
    .venv\Scripts\pip.exe install -r requirements.txt
)

if "%TAX_MIDTIER_URL%"=="" set TAX_MIDTIER_URL=http://127.0.0.1:8000
echo Launching FintechDataLLC Windows Thick Client (Mid-Tier: %TAX_MIDTIER_URL%) ...
.venv\Scripts\python.exe main.py --api-url "%TAX_MIDTIER_URL%"
endlocal
