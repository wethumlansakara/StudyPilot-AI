@echo off
echo Starting StudyPilot AI...

start "StudyPilot Backend" cmd /k "cd /d %~dp0backend && venv\Scripts\activate.bat && uvicorn main:app --reload --host 0.0.0.0"
start "StudyPilot Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo Backend and frontend are starting in separate windows.
echo Backend:  http://127.0.0.1:8000
echo Frontend: http://localhost:5173
echo.
echo Close those windows (or press Ctrl+C in each) to stop the servers.
