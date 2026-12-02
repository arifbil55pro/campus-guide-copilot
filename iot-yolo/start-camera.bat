@echo off
cd /d "%~dp0"

if not exist ".cache\temp" mkdir ".cache\temp"
if not exist ".cache\pip" mkdir ".cache\pip"

set "TEMP=%~dp0.cache\temp"
set "TMP=%~dp0.cache\temp"
set "PIP_CACHE_DIR=%~dp0.cache\pip"

if not exist ".venv\Scripts\python.exe" (
    echo [INFO] Membuat lingkungan Python di Drive D agar tidak memakai ruang Drive C...
    python -m venv .venv
)

".venv\Scripts\python.exe" -c "import cv2, ultralytics, requests, dotenv" 2>nul
if errorlevel 1 (
    echo [INFO] Menginstall library YOLO ke Drive D...
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt
    if errorlevel 1 (
        echo [ERROR] Instalasi gagal.
        pause
        exit /b 1
    )
)

echo [INFO] Menyalakan kamera deteksi ruangan...
".venv\Scripts\python.exe" detector.py
