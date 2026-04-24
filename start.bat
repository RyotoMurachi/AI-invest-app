@echo off
echo Starting AI Invest Simulator...
echo.

REM Start backend
echo [1/2] Starting backend (FastAPI) on http://localhost:8000
start "AI Invest Backend" cmd /k "cd /d "%~dp0backend" && python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload"

REM Wait a moment then start frontend
timeout /t 2 /nobreak >nul

echo [2/2] Starting frontend (React) on http://localhost:3000
start "AI Invest Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo Dashboard: http://localhost:3000
echo API docs:  http://localhost:8000/docs
echo.
echo Press any key to exit this window (servers keep running)
pause >nul
