@echo off
setlocal
chcp 65001 >nul
where node.exe >nul 2>&1
if errorlevel 1 (
 echo 需要 Node.js 22 或以上版本。
 pause
 exit /b 1
)
node.exe -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)"
if errorlevel 1 (
 echo 请将 Node.js 更新到 22 或以上版本。
 pause
 exit /b 1
)
node.exe "%~dp0源码\offline.mjs"
if errorlevel 1 (
 echo 安装未完成，请查看上方提示。
 pause
 exit /b 1
)
echo 可以在 DSH 新会话的模式菜单里选择公司模式。
pause