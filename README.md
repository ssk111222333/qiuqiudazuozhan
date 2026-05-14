# 球球大作战 - 运行指南

## 🚀 正确启动游戏的方法

### 方法 1：使用 Python 启动本地服务器（最简单）

#### 步骤 1：打开命令行
1. 按 `Win + X` 键，选择 "Windows PowerShell" 或 "终端"
2. 或在文件夹中按住 `Shift + 右键`，选择 "在此处打开 PowerShell 窗口"

#### 步骤 2：导航到项目目录
```powershell
cd "d:\trea\trea project\project1\html"
```

#### 步骤 3：启动服务器
**Python 3.x:**
```powershell
python -m http.server 8080
```

**Python 2.x:**
```powershell
python -m SimpleHTTPServer 8080
```

#### 步骤 4：访问游戏
打开浏览器，访问：
```
http://localhost:8080
```

---

### 方法 2：使用 VS Code Live Server（推荐）

#### 步骤 1：安装扩展
1. 打开 VS Code
2. 按 `Ctrl + Shift + X` 打开扩展商店
3. 搜索 "Live Server"
4. 点击安装（作者：Ritwick Dey）

#### 步骤 2：启动
1. 在 VS Code 中打开项目文件夹
2. 右键点击 `index.html`
3. 选择 "Open with Live Server"

#### 步骤 3：自动访问
浏览器会自动打开：`http://127.0.0.1:5500`

---

### 方法 3：使用 Node.js http-server

#### 步骤 1：安装 http-server（仅一次）
```powershell
npm install -g http-server
```

#### 步骤 2：启动服务器
```powershell
cd "d:\trea\trea project\project1\html"
http-server -p 8080 -c-1
```

参数说明：
- `-p 8080`: 使用端口 8080
- `-c-1`: 禁用缓存（开发时有用）

#### 步骤 3：访问
```
http://localhost:8080
```

---

### 方法 4：使用 PHP 内置服务器

如果已安装 PHP：
```powershell
cd "d:\trea\trea project\project1\html"
php -S localhost:8080
```

---

## 🔍 故障排查

### 问题 1：资源加载失败（样式/脚本不生效）

**检查清单：**
1. ✅ 文件是否在正确目录？
   ```
   html/
   ├── index.html
   ├── style.css       ✓ 需要在同级
   ├── script.js       ✓ 需要在同级
   └── ...
   ```

2. ✅ 控制台是否有错误？
   - 按 F12 打开开发者工具
   - 查看 Console 标签

3. ✅ 协议是否正确？
   - ❌ `file://` 可能有问题
   - ✅ `http://` 或 `https://` 正常

**测试方法：**
打开 `test-resources.html` 进行快速检测！

---

### 问题 2：CORS 错误或 Canvas 操作被阻止

**症状：**
- 控制台显示 "Access-Control-Allow-Origin"
- Canvas `getImageData()` 或 `toDataURL()` 报错

**解决：**
使用本地 Web 服务器（方法 1-4），不要直接双击打开 HTML。

---

### 问题 3：端口被占用

**错误示例：**
```
Error: Port 8080 is already in use
```

**解决：**
更换端口号：
```powershell
python -m http.server 3000
# 或
http-server -p 3000
```
然后访问 `http://localhost:3000`

---

### 问题 4：Python 命令找不到

**检查：**
```powershell
python --version
# 或
py --version
```

**解决：**
- 安装 Python 从 https://www.python.org/downloads/
- 安装时勾选 "Add Python to PATH"

---

## 📝 为什么需要本地服务器？

### `file://` vs `http://` 协议对比

| 功能 | file:// 协议 | http:// 协议 |
|------|------------|------------|
| CSS/JS 加载 | 通常可以 | 完全支持 |
| ES6 模块 | ❌ 经常失败 | ✅ 支持 |
| Canvas 操作 | ❌ 受限 | ✅ 正常 |
| fetch/AJAX | ❌ CORS 错误 | ✅ 正常 |
| Service Workers | ❌ 不支持 | ✅ 支持 |
| localStorage | ✅ 支持 | ✅ 支持 |

### 安全原因
浏览器对 `file://` 协议有严格限制，防止恶意脚本访问本地文件系统。

---

## 🎯 快速开始（一键启动脚本）

让我们为您创建启动脚本：

### Windows 批处理脚本

创建 `启动游戏.bat`：
```batch
@echo off
cd /d "%~dp0"
echo ==========================================
echo   球球大作战 - 本地服务器启动中...
echo ==========================================
echo.
echo 正在启动 Python HTTP 服务器...
echo 如果没有 Python，请使用其他方法。
echo.
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 未找到 Python！
    echo.
    echo 请安装 Python 或使用 VS Code Live Server。
    echo.
    pause
    exit /b 1
)

echo [成功] 找到 Python
echo.
echo 服务器地址: http://localhost:8080
echo 按 Ctrl+C 停止服务器
echo.
python -m http.server 8080
pause
```

---

## 📋 项目文件说明

```
html/
├── index.html              # 游戏主页面 🌟
├── style.css               # 游戏样式
├── script.js               # 游戏逻辑
├── test-resources.html     # 资源加载测试工具
├── test-parameters.js      # 参数验证脚本
├── mobile/                 # 移动端版本
│   └── index.html
├── multiplayer/            # 多人联机版本
│   ├── server.js
│   ├── client.html
│   └── package.json
└── *.html                  # 各个功能演示
```

---

## 🌐 GitHub Pages 部署指南

### 方法 5：部署到 GitHub Pages（推荐用于生产环境）

#### 步骤 1：创建 GitHub 仓库
1. 登录 [GitHub](https://github.com/)
2. 点击 **New** 创建新仓库
3. 仓库名称建议：`ball-ball-game` 或 `battle-of-balls`
4. 选择 **Public**（免费版）
5. 点击 **Create repository**

#### 步骤 2：上传项目文件
```bash
# 在本地项目目录执行
git init
git add .
git commit -m "Initial commit: 球球大作战游戏"
git remote add origin https://github.com/您的用户名/仓库名.git
git push -u origin main
```

#### 步骤 3：配置 GitHub Pages
1. 进入仓库 → **Settings** → **Pages**
2. **Source** 选择：`main branch`
3. **Folder** 选择：`/(root)`
4. 点击 **Save**

#### 步骤 4：等待部署
- 部署可能需要 1-5 分钟
- 访问地址：`https://您的用户名.github.io/仓库名/`

#### 步骤 5：自动部署（推荐）
配置 GitHub Actions 自动部署：
```yaml
# .github/workflows/deploy.yml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: peaceiris/actions-gh-pages@v4
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          publish_dir: ./
```

### 部署成功后的访问地址
```
https://您的用户名.github.io/仓库名/
```

---

## 💡 开发建议

### 开发时推荐：
1. 使用 **VS Code + Live Server** 扩展
2. 开启浏览器开发者工具（F12）
3. 禁用浏览器缓存（F12 → Network → Disable cache）

### 生产部署时：
- ✅ **GitHub Pages**（免费，适合静态网站）
- ✅ **Vercel**（免费，自动部署）
- ✅ **Netlify**（免费，自动部署）
- ✅ 任何 Web 服务器（Apache、Nginx、IIS 等）

---

## 🆘 仍有问题？

1. 运行 `test-resources.html` 进行诊断
2. 检查浏览器控制台（F12）错误
3. 确认文件路径是否正确
4. 尝试不同的启动方法

---

**祝游戏愉快！** 🎮
