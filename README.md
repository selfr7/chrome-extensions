# Chrome Extensions

个人自用与分享的浏览器扩展合集（Chrome Manifest V3）。

## 插件列表

| 插件名称 | 目录 | 简介 |
| :--- | :--- | :--- |
| **WeRead AI 伴读助手** | [`weread-ai-companion/`](./weread-ai-companion/) | 微信读书网页版实时捕获划线，侧边栏向自定义 AI 接口提问，并一键写回划线笔记 |

## 安装方式（开发者模式）

1. 下载本仓库代码（或从 Releases 下载对应插件压缩包并解压）。
2. 打开 Chrome 浏览器，访问 `chrome://extensions/`。
3. 开启右上角 **开发者模式**。
4. 点击 **加载已解压的扩展程序**，选择具体插件子目录（例如 `weread-ai-companion`）。

## 隐私与免责声明

- 所有扩展均在用户本地浏览器运行，API Key 与阅读笔记等配置仅保存于浏览器本地存储（`chrome.storage.local`），详见 [PRIVACY.md](./PRIVACY.md)。
- 本仓库中的第三方辅助工具与对应网站官方（如微信读书 / 腾讯）无隶属关系，仅供个人学习与效率提升使用。
