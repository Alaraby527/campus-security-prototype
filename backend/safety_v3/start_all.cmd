@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动识别服务(8003)与前端平台(8080)...
start "识别服务 8003" cmd /k python server.py
timeout /t 6 >nul
start "前端平台 8080" cmd /k python -m http.server 8080 -d "%~dp0..\client_dist"
timeout /t 3 >nul
start http://127.0.0.1:8080
echo.
echo 前端页面: http://127.0.0.1:8080   识别服务: http://127.0.0.1:8003/docs
echo 关闭两个命令行窗口即停止服务。
