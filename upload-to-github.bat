@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo ==========================================
echo   CSDN 自动发布插件 - GitHub 上传工具
echo ==========================================
echo.

REM 检查是否在正确的目录
if not exist "csdn-auto-publish\manifest.json" (
    echo ❌ 错误：请在项目根目录运行此脚本
    pause
    exit /b 1
)

cd csdn-auto-publish

REM 步骤1：初始化 Git 仓库
echo 📦 步骤 1/5: 初始化 Git 仓库...
if not exist ".git" (
    git init
    echo ✅ Git 仓库初始化完成
) else (
    echo ✅ Git 仓库已存在
)
echo.

REM 步骤2：添加所有文件
echo 📝 步骤 2/5: 添加文件到 Git...
git add .
echo ✅ 文件添加完成
echo.

REM 显示将要提交的文件
echo 📋 将要提交的文件：
git status --short
echo.

REM 步骤3：创建提交
echo 💾 步骤 3/5: 创建提交...
set /p commit_msg="请输入提交信息 (直接回车使用默认): "
if "!commit_msg!"=="" set commit_msg=Initial commit: CSDN 自动发布插件 v1.0.0
git commit -m "!commit_msg!"
echo ✅ 提交创建完成
echo.

REM 步骤4：添加远程仓库
echo 🔗 步骤 4/5: 配置远程仓库...
set /p github_username="请输入你的 GitHub 用户名: "

if "!github_username!"=="" (
    echo ❌ 错误：用户名不能为空
    pause
    exit /b 1
)

set remote_url=https://github.com/!github_username!/csdn-auto-publish.git

REM 检查是否已有远程仓库
git remote | findstr "origin" >nul
if !errorlevel! equ 0 (
    echo ⚠️  远程仓库已存在，正在更新...
    git remote set-url origin !remote_url!
) else (
    git remote add origin !remote_url!
)

echo ✅ 远程仓库配置完成: !remote_url!
echo.

REM 步骤5：推送到 GitHub
echo 🚀 步骤 5/5: 推送到 GitHub...
echo ⚠️  如果这是首次推送，可能需要输入 GitHub 用户名和 Token
echo.

REM 确保分支名为 main
git branch -M main

REM 推送
git push -u origin main

if !errorlevel! equ 0 (
    echo.
    echo ==========================================
    echo   ✅ 上传成功！
    echo ==========================================
    echo.
    echo 🎉 你的项目已成功上传到 GitHub！
    echo.
    echo 📍 仓库地址：
    echo    https://github.com/!github_username!/csdn-auto-publish
    echo.
    echo 📝 下一步：
    echo    1. 访问仓库地址查看项目
    echo    2. 修改 README.md 中的用户名和邮箱
    echo    3. 添加项目描述和标签
    echo    4. 创建第一个 Release
    echo.
) else (
    echo.
    echo ==========================================
    echo   ❌ 上传失败
    echo ==========================================
    echo.
    echo 可能的原因：
    echo   1. 仓库不存在 - 请先在 GitHub 创建仓库
    echo   2. 认证失败 - 请检查用户名和 Token
    echo   3. 网络问题 - 请检查网络连接
    echo.
    echo 💡 解决方法：
    echo   1. 访问 https://github.com/new 创建仓库
    echo   2. 仓库名称必须是: csdn-auto-publish
    echo   3. 创建 Personal Access Token (需要 repo 权限)
    echo   4. 重新运行此脚本
    echo.
)

pause
