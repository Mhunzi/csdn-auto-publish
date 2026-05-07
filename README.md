# CSDN 博客自动发布助手

<div align="center">

![CSDN Logo](https://img.shields.io/badge/CSDN-FC5531?style=for-the-badge&logo=csdn&logoColor=white)
![Chrome](https://img.shields.io/badge/Chrome-4285F4?style=for-the-badge&logo=google-chrome&logoColor=white)
![Edge](https://img.shields.io/badge/Edge-0078D7?style=for-the-badge&logo=microsoft-edge&logoColor=white)

一个功能强大的浏览器插件，用于批量自动发布 Markdown 文章到 CSDN 博客平台。

[功能特性](#-功能特性) • [安装方法](#-安装方法) • [使用指南](#-使用指南) • [常见问题](#-常见问题)

</div>

---

## ✨ 功能特性

### 核心功能

- 📁 **文件夹批量读取** - 一次性读取整个文件夹中的所有 Markdown 文件
- 📊 **每日发布限制** - 自动限制每天最多发布 10 篇文章，剩余文章保留在队列中
- 🔒 **默认粉丝可见** - 所有文章默认设置为仅粉丝可见
- 🏷️ **智能标签** - 默认标签为"人工智能、AI、智能体、大模型"，可自定义
- 🖼️ **随机封面** - 从 images_front 文件夹自动选择封面图片
- 📝 **未发布列表** - 只显示未发布的文章，支持删除操作
- ⏰ **定时发布** - 支持设置定时发布，自动按间隔发布
- 🤖 **模拟人工操作** - 发布间隔随机 30-60 秒，避免被检测
- 📈 **发布历史** - 自动记录每天的发布数量和已发布文章

### 界面预览

```
┌─────────────────────────────────────┐
│  CSDN 博客发布助手          已登录  │
├─────────────────────────────────────┤
│ 登录 | 上传 | 定时 | 队列 | 博客管理 │
├─────────────────────────────────────┤
│                                     │
│  📁 选择文件夹                       │
│  🖼️ 选择封面文件夹                   │
│  🏷️ 默认标签：AI、智能体、大模型      │
│  📊 今日发布：3/10                   │
│                                     │
│  [开始发布]                          │
│                                     │
└─────────────────────────────────────┘
```

---

## 📦 安装方法

### Chrome / Edge / 夸克浏览器

1. **下载项目**
   ```bash
   git clone https://github.com/你的用户名/csdn-auto-publish.git
   cd csdn-auto-publish
   ```

2. **安装插件**
   - 打开浏览器扩展管理页面：
     - Chrome: `chrome://extensions/`
     - Edge: `edge://extensions/`
     - 夸克: 设置 → 扩展程序
   - 开启"开发者模式"
   - 点击"加载已解压的扩展程序"
   - 选择 `csdn-auto-publish` 文件夹

3. **完成安装**
   - 插件图标会出现在浏览器工具栏
   - 点击图标即可使用

---

## 🚀 使用指南

### 快速开始

#### 1. 登录 CSDN 账号

- 点击插件图标打开面板
- 在"登录"标签页，点击"打开 CSDN 登录页"
- 在打开的页面中登录你的 CSDN 账号
- 登录成功后会自动检测

#### 2. 准备封面图片

```bash
# 在项目根目录创建 image_front 文件夹
mkdir image_front

# 将封面图片放入该文件夹
cp your-covers/*.jpg image_front/
```

在插件的"上传"标签页，选择 `image_front` 文件夹。

#### 3. 准备 Markdown 文件

**推荐格式**：

```markdown
---
title: 文章标题
---

# 文章标题

文章内容...

## 小节标题

更多内容...
```

在插件的"上传"标签页，选择包含 `.md` 文件的文件夹。

#### 4. 开始发布

1. 切换到"队列"标签页
2. 查看待发布的文章列表
3. 点击"开始发布"按钮
4. 观察发布日志

---

## 📖 详细文档

- [完整使用说明](./使用说明.md) - 详细的使用步骤和功能介绍
- [标题提取说明](./标题提取说明.md) - Markdown 文件标题提取规则
- [更新日志](./更新日志.md) - 版本更新记录
- [修改总结](./修改总结.md) - 技术实现细节

---

## ⚙️ 配置说明

### 默认设置

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| 每日发布限制 | 10 篇 | 可在代码中修改 `DAILY_PUBLISH_LIMIT` |
| 默认标签 | 人工智能、AI、智能体、大模型 | 可在代码中修改 `DEFAULT_TAGS` |
| 可见范围 | 仅粉丝可见 | 锁定，无法修改 |
| 发布间隔 | 30-60 秒（随机） | 可在代码中修改 |
| 文章类型 | 原创 | 可在界面中选择 |

### 自定义配置

#### 修改每日发布限制

在 `popup.js` 中找到：

```javascript
const DAILY_PUBLISH_LIMIT = 10;
```

修改数字即可（建议不超过 15 篇）。

#### 修改默认标签

在 `popup.js` 中找到：

```javascript
const DEFAULT_TAGS = ['人工智能', 'AI', '智能体', '大模型'];
```

修改为你想要的标签。

#### 修改发布间隔

在 `popup.js` 中找到：

```javascript
const randomDelay = 30000 + Math.random() * 30000; // 30-60秒
```

修改数字即可（单位：毫秒）。

---

## ❓ 常见问题

<details>
<summary><b>Q: 为什么登录后显示"未登录"？</b></summary>

**A**: 尝试以下方法：
1. 点击"手动检测登录状态"按钮
2. 确保在 CSDN 官网（csdn.net）已登录
3. 清除浏览器缓存后重新登录
</details>

<details>
<summary><b>Q: 为什么文章发布失败？</b></summary>

**A**: 可能的原因：
- 登录状态过期 → 重新登录
- 文章包含敏感词 → 修改内容
- 网络连接问题 → 检查网络
- CSDN 服务器繁忙 → 稍后重试
</details>

<details>
<summary><b>Q: 如何重置每日发布计数？</b></summary>

**A**: 每天 00:00 会自动重置，无需手动操作。
</details>

<details>
<summary><b>Q: 已发布的文章可以再次发布吗？</b></summary>

**A**: 不可以。插件会记住已发布的文章标题，避免重复发布。
</details>

<details>
<summary><b>Q: 为什么选择文件夹后没有显示文件？</b></summary>

**A**: 确保：
- 文件夹中包含 `.md` 或 `.markdown` 文件
- 文件没有被其他程序占用
- 文件编码为 UTF-8
- 浏览器版本支持 `webkitdirectory` 属性（Chrome 88+）
</details>

---

## 🔧 技术栈

- **Manifest V3** - Chrome 扩展最新版本
- **Vanilla JavaScript** - 无框架依赖
- **marked.js** - Markdown 解析
- **Chrome Extension APIs** - tabs, storage, alarms, cookies

---

## 📊 项目结构

```
csdn-auto-publish/
├── csdn-auto-publish/          # 插件主目录
│   ├── manifest.json          # 插件配置
│   ├── popup.html             # 界面
│   ├── popup.js               # 主逻辑
│   ├── popup.css              # 样式
│   ├── background.js          # 后台服务
│   ├── content.js             # 内容脚本
│   ├── marked.min.js          # Markdown 解析
│   └── icons/                 # 图标文件
├── image_front/               # 封面图片文件夹
├── README.md                  # 项目说明
├── 使用说明.md                # 使用指南
├── 标题提取说明.md            # 标题提取规则
├── 更新日志.md                # 版本记录
└── 修改总结.md                # 技术文档
```

---

## 🤝 贡献指南

欢迎提交 Issue 和 Pull Request！

### 开发环境

1. Fork 本项目
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

### 代码规范

- 使用 2 空格缩进
- 函数命名使用驼峰命名法
- 添加必要的注释
- 保持代码简洁易读

---

## 📄 许可证

本项目采用 MIT 许可证 - 详见 [LICENSE](LICENSE) 文件

---

## ⚠️ 免责声明

本插件仅供学习和研究使用，请遵守 CSDN 平台的使用规则。使用本插件产生的任何后果由使用者自行承担。

---

## 🌟 Star History

如果这个项目对你有帮助，请给个 Star ⭐️

---

## 📞 联系方式

- 提交 Issue: [GitHub Issues](https://github.com/你的用户名/csdn-auto-publish/issues)
- 邮箱: your-email@example.com

---

<div align="center">

**Made with ❤️ by [Your Name]**

[⬆ 回到顶部](#csdn-博客自动发布助手)

</div>
