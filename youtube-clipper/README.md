# YouTube Clipper · 片段

在 YouTube 页面里选择一段视频，循环预览，然后直接保存 MP4。无需先下载完整视频，再打开剪辑软件。

**macOS · Chrome 扩展 · MIT License · v1.1.1**

## 功能

- 苹果视频修剪风格的黄色双端选区。
- 全片定位、选区缩放、时间输入与 0.01 秒微调。
- 循环播放选区，按需读取真实画面缩略图。
- 浮动面板可通过标题栏拖动，自动限制在窗口范围内。
- 本地导出 H.264 / AAC MP4，保留来源链接及时间段 JSON。
- 一次编码导出；Mac 硬件编码可用时启用，否则使用软件编码。

## 下载与安装

从 [Releases](https://github.com/guangjun5952/youtube-clipper/releases/latest) 下载 macOS 安装包，解压后打开「使用文档.html」。

1. 准备依赖。已安装 [Homebrew](https://brew.sh/) 的用户，在终端执行：

   ```sh
   brew install python node yt-dlp ffmpeg
   ```

2. 将解压后的文件夹放在固定位置，双击 `安装本地助手.command`，确认提示安装成功。
3. 打开 `chrome://extensions`，开启开发者模式，选择「加载已解压的扩展程序」，加载包内 **extension** 文件夹。
4. 刷新 YouTube 视频页。若没有自动显示，点击扩展图标 →「显示时间轴」。

请保留 extension 文件夹；浏览器会持续从该目录加载扩展。

源码安装：克隆本仓库后，也可按上述步骤运行安装脚本并加载 extension。

## 使用

1. 播放或定位到参考画面，点击「从当前画面选取」；长视频也可以拖动「全片定位」滑条。
2. 拖动黄色手柄设置入点、出点。用「放大选区」及时间输入框微调。
3. 左侧播放按钮循环预览；「载入画面」读取当前视窗内的缩略图。
4. 选择分辨率后点击「下载片段」。

文件保存在 `~/Downloads/YouTube Clips`。按住面板顶部标题栏可以把它移到不遮挡的位置。

完整教程：[安装、使用及常见问题](docs/使用文档.md)。也可下载 [HTML 文档](docs/使用文档.html) 后用浏览器打开。

## 支持范围

- 当前安装器仅支持 macOS，推荐 Chrome。安装器也注册 Edge、Chromium；Arc 可加载扩展，跨设备兼容性仍需验证。
- Windows、Safari、Firefox 暂不支持。单段长度限制为 0.1–600 秒。
- 面向普通 YouTube 点播视频；直播、Shorts 专用页面、登录验证、会员或受保护视频暂不支持。
- 时间输入显示到毫秒，但实际画面与导出精度受源视频帧率及浏览器解码影响，不宣称逐帧编辑。
- 网络和视频源会影响速度。YouTube 机制变化可能需要更新 yt-dlp。
- 不自动读取浏览器 Cookie。请仅处理有权下载或使用的内容。

## 工作方式与权限

```text
YouTube 页面选区
    → 扩展后台
    → Native Messaging 本地助手
    → yt-dlp + FFmpeg
    → MP4 与来源 JSON
```

扩展只请求 www.youtube.com 的访问权限和 nativeMessaging。助手由浏览器按需启动，无常驻 HTTP 服务；没有配置额外的上传服务器。下载会连接 YouTube 等视频服务。

本仓库包含自编运行源码；Python、Node.js、yt-dlp、FFmpeg 等第三方工具需另行安装，它们遵循各自许可证。

## 开发与验证

基础检查需要 Node.js 和 Python 3，无需安装 npm 依赖：

```sh
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
```

浏览器交互测试另需 FFmpeg 和 Playwright：

```sh
npm install
npx playwright install chromium
npm run test:ui
```

交互测试会生成本地测试视频并验证：拖动、精细输入、循环播放、缩略图、浮动面板、窄窗口，以及 31 分钟测试视频第 25 分钟的选段。此测试使用模拟的扩展连接，不等同于真实 YouTube 下载测试。

历史网络实测：相同的 12 秒、1080p 选区，双次编码约 49 秒、单次硬件编码约 18 秒。仅一次样本，网络缓存与抖动会影响结果，不是速度保证。没有在每种全新 Mac 环境上验证。

## 打包

```sh
python3 scripts/package.py
```

在 dist 生成安装包。只收录运行源码、许可证和使用文档，不包含生成的媒体或测试结果。

## 反馈与贡献

请在 [Issues](https://github.com/guangjun5952/youtube-clipper/issues) 中提供插件版本、macOS 版本、浏览器名称及复现步骤。界面未显示时可附扩展弹窗中的「页面诊断」。不要提交账号凭证、Cookie 或私人视频信息。

欢迎提交 Pull Request。请保持时间轴与浮动面板行为兼容，并运行与变更相关的测试。

## 许可证

[MIT](LICENSE) © 2026 guangjun5952
