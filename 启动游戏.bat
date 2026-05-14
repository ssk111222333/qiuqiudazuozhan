@echo off
chcp 65001 >nul
cd /d "%~dp0"

cls
echo ==========================================
echo    球球大作战 - 本地服务器启动器
echo ==========================================
echo.

set PORT=8080
set SERVER_METHOD=

:: 检测可用的服务器工具
echo [1/4] 正在检测可用的启动方式...

:: 尝试 Python 3
python --version >nul 2>&1
if %errorlevel% equ 0 (
    echo ✓ 检测到 Python
    set SERVER_METHOD=python
    goto :start_server
)

:: 尝试 py 启动器
py --version >nul 2>&1
if %errorlevel% equ 0 (
    echo ✓ 检测到 Python 启动器
    set SERVER_METHOD=py
    goto :start_server
)

:: Python 不可用，显示替代方案
echo ✗ 未检测到 Python
echo.
echo ==========================================
echo    未找到 Python，请使用以下方法之一：
echo ==========================================
echo.
echo 方法 A: 安装 Python
echo   1. 访问 https://www.python.org/downloads/
echo   2. 下载并安装 Python（勾选 "Add to PATH"）
echo.
echo 方法 B: 使用 VS Code Live Server（推荐）
echo   1. 在 VS Code 中安装 "Live Server" 扩展
echo   2. 右键 index.html -^> "Open with Live Server"
echo.
echo 方法 C: 使用 Node.js http-server
echo   npm install -g http-server
echo   http-server -p %PORT%
echo.
echo 方法 D: 直接测试（不推荐）
echo   直接双击 index.html 可能有功能限制
echo.
echo ==========================================
pause
exit /b 1

:start_server
echo.
echo [2/4] 正在启动本地服务器...
echo.
echo ==========================================
echo    服务器即将启动！
echo ==========================================
echo.
echo 📍 访问地址: http://localhost:%PORT%
echo 📂 工作目录: %CD%
echo.
echo   按 Ctrl+C 可以停止服务器
echo.
echo ==========================================
echo.

timeout /t 2 /nobreak >nul

if "%SERVER_METHOD%"=="python" (
    python -m http.server %PORT%
) else if "%SERVER_METHOD%"=="py" (
    py -m http.server %PORT%
)

:end
echo.
echo 服务器已停止。
pause
