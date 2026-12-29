@echo off
title Overdose Launcher (db_akademik_kelas)
echo ============================================================
echo   Overdose - Database Systems Final Project Launcher
echo ============================================================
echo.

if not exist "%~dp0backend\.env" (
    echo [WARN] backend\.env belum ada. Menyalin dari .env.example...
    copy "%~dp0backend\.env.example" "%~dp0backend\.env" >nul
    echo [ACTION] Silakan isi DB_PASSWORD di backend\.env terlebih dahulu!
    pause
    exit /b 1
)

echo [1/3] Menjalankan Backend Express (http://localhost:5001)...
start "Overdose Backend (5001)" cmd /k "cd /d "%~dp0backend" && npm run dev"

echo [2/3] Menjalankan Frontend Vite (http://localhost:5173)...
start "Overdose Frontend (5173)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo [3/3] Menunggu server siap lalu membuka browser...
timeout /t 4 /nobreak >nul
start http://localhost:5173

echo.
echo Selesai! Biarkan jendela Backend dan Frontend tetap terbuka selama demo.
pause
