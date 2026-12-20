@echo off
setlocal
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    python -m venv .venv
    .venv\Scripts\python.exe -m pip install --upgrade pip
    .venv\Scripts\pip.exe install -r requirements.txt
)

.venv\Scripts\pip.exe install pyinstaller
.venv\Scripts\pyinstaller.exe --noconfirm --onefile --windowed --name "FintechDataLLC_TaxClient" main.py

echo.
echo Built standalone Windows executable at:
echo   %cd%\dist\FintechDataLLC_TaxClient.exe
endlocal
