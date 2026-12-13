@echo off
echo Starting StudyPilot AI in the background...

if not exist "%~dp0logs" mkdir "%~dp0logs"

powershell -Command "Start-Process -FilePath '%~dp0backend\venv\Scripts\uvicorn.exe' -ArgumentList 'main:app --reload --host 0.0.0.0' -WorkingDirectory '%~dp0backend' -WindowStyle Hidden -RedirectStandardOutput '%~dp0logs\backend.log' -RedirectStandardError '%~dp0logs\backend-error.log'"

powershell -Command "Start-Process -FilePath 'cmd.exe' -ArgumentList '/c npm run dev' -WorkingDirectory '%~dp0frontend' -WindowStyle Hidden -RedirectStandardOutput '%~dp0logs\frontend.log' -RedirectStandardError '%~dp0logs\frontend-error.log'"

echo.
echo Backend and frontend are now running in the background - no windows to close.
echo Backend:  http://127.0.0.1:8000
echo Frontend: http://localhost:5173
echo.
echo Check the "logs" folder if something looks broken.
echo Run stop.bat whenever you want to shut them down.
