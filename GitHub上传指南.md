# 📤 上传到 GitHub 完整指南

## 🎯 准备工作

### 1. 安装 Git

如果还没有安装 Git，请先安装：

**Windows**:
- 下载：https://git-scm.com/download/win
- 安装后，打开 Git Bash

**验证安装**:
```bash
git --version
```

### 2. 配置 Git（首次使用）

```bash
# 设置用户名
git config --global user.name "你的名字"

# 设置邮箱
git config --global user.email "your-email@example.com"
```

### 3. 创建 GitHub 账号

如果还没有 GitHub 账号：
1. 访问 https://github.com
2. 点击 "Sign up" 注册
3. 验证邮箱

---

## 📋 上传步骤

### 第一步：在 GitHub 创建仓库

1. 登录 GitHub
2. 点击右上角的 "+" → "New repository"
3. 填写信息：
   - **Repository name**: `csdn-auto-publish`
   - **Description**: `CSDN 博客自动发布助手 - 批量发布 Markdown 文章到 CSDN`
   - **Public/Private**: 选择 Public（公开）
   - **不要勾选** "Add a README file"（我们已经有了）
   - **不要勾选** "Add .gitignore"（我们已经有了）
   - **License**: 选择 MIT License（或者不选，我们已经有了）
4. 点击 "Create repository"

### 第二步：初始化本地仓库

打开 **Git Bash** 或 **命令提示符**，执行以下命令：

```bash
# 进入项目目录
cd "d:\系统默认桌面存储\vscode_work\csdn-auto-publish"

# 初始化 Git 仓库
git init

# 添加所有文件
git add .

# 查看将要提交的文件
git status

# 创建第一次提交
git commit -m "Initial commit: CSDN 自动发布插件 v1.0.0"
```

### 第三步：连接到 GitHub 仓库

```bash
# 添加远程仓库（替换成你的 GitHub 用户名）
git remote add origin https://github.com/你的用户名/csdn-auto-publish.git

# 查看远程仓库
git remote -v
```

### 第四步：推送到 GitHub

```bash
# 推送到 GitHub（首次推送）
git push -u origin main
```

**如果提示分支名是 master 而不是 main**：
```bash
# 重命名分支
git branch -M main

# 再次推送
git push -u origin main
```

**如果需要登录**：
- 输入你的 GitHub 用户名
- 输入你的 Personal Access Token（不是密码）

---

## 🔑 创建 Personal Access Token

如果推送时需要登录，需要创建 Token：

1. 登录 GitHub
2. 点击右上角头像 → Settings
3. 左侧菜单最下方 → Developer settings
4. Personal access tokens → Tokens (classic)
5. Generate new token → Generate new token (classic)
6. 填写信息：
   - **Note**: `CSDN Auto Publish`
   - **Expiration**: 选择过期时间（建议 90 days）
   - **Select scopes**: 勾选 `repo`（完整的仓库访问权限）
7. 点击 "Generate token"
8. **复制 Token**（只显示一次，保存好）

使用 Token 登录：
- Username: 你的 GitHub 用户名
- Password: 粘贴刚才复制的 Token

---

## ✅ 验证上传成功

1. 访问 `https://github.com/你的用户名/csdn-auto-publish`
2. 应该能看到所有文件
3. README.md 会自动显示在页面下方

---

## 📝 后续更新

当你修改代码后，使用以下命令更新：

```bash
# 查看修改的文件
git status

# 添加修改的文件
git add .

# 提交修改
git commit -m "描述你的修改"

# 推送到 GitHub
git push
```

---

## 🎨 美化 README

### 1. 修改 README.md

打开 `README.md`，修改以下内容：

```markdown
# 第 1 行：替换用户名
[GitHub Issues](https://github.com/你的用户名/csdn-auto-publish/issues)

# 第 2 行：替换邮箱
- 邮箱: your-email@example.com

# 第 3 行：替换名字
**Made with ❤️ by [Your Name]**
```

### 2. 添加项目主题标签

在 GitHub 仓库页面：
1. 点击右侧的 "⚙️ Settings"
2. 在 "About" 部分点击 "⚙️ 编辑"
3. 添加 Topics（标签）：
   - `chrome-extension`
   - `csdn`
   - `markdown`
   - `automation`
   - `blog`
   - `publisher`

### 3. 添加项目描述

在 "About" 部分：
- **Description**: `CSDN 博客自动发布助手 - 批量发布 Markdown 文章到 CSDN，支持定时发布、智能标签、每日限制`
- **Website**: 留空或填写你的博客地址

---

## 📦 发布 Release

### 创建第一个版本

1. 在 GitHub 仓库页面，点击右侧的 "Releases"
2. 点击 "Create a new release"
3. 填写信息：
   - **Tag version**: `v1.0.0`
   - **Release title**: `v1.0.0 - 首次发布`
   - **Description**: 复制 `更新日志.md` 的内容
4. 点击 "Publish release"

---

## 🌟 推广项目

### 1. 添加 Star

给自己的项目点个 Star ⭐

### 2. 分享到社交媒体

- 微博
- 知乎
- CSDN 博客
- 掘金

### 3. 提交到插件商店

**Chrome Web Store**:
1. 访问 https://chrome.google.com/webstore/devconsole
2. 注册开发者账号（需支付 $5）
3. 上传插件 ZIP 包
4. 填写详细信息
5. 提交审核

---

## 🐛 常见问题

### Q1: git push 时提示 "Permission denied"

**A**: 检查：
1. 远程仓库地址是否正确
2. 是否使用了正确的 Token
3. Token 是否有 `repo` 权限

### Q2: git push 时提示 "Updates were rejected"

**A**: 执行：
```bash
git pull origin main --rebase
git push origin main
```

### Q3: 如何删除已提交的敏感文件？

**A**: 使用 git filter-branch 或 BFG Repo-Cleaner

### Q4: 如何修改提交信息？

**A**: 
```bash
# 修改最后一次提交
git commit --amend -m "新的提交信息"

# 强制推送
git push -f origin main
```

---

## 📞 需要帮助？

如果遇到问题：
1. 查看 Git 错误信息
2. 搜索错误信息
3. 在 GitHub Issues 提问

---

## ✅ 检查清单

上传前确认：

- [ ] 已删除 image_front 中的图片
- [ ] 已创建 .gitignore 文件
- [ ] 已创建 LICENSE 文件
- [ ] 已更新 README.md 中的用户名和邮箱
- [ ] 已测试插件功能正常
- [ ] 已提交所有文件
- [ ] 已推送到 GitHub
- [ ] 已验证 GitHub 页面显示正常

---

**祝你上传顺利！** 🚀
