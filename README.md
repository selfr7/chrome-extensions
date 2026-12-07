# Chrome Extensions

个人自用与分享的浏览器扩展合集（Chrome Manifest V3）。

只要其中一个插件时，直接下载表格里的压缩包即可，不必克隆整个仓库。

## 插件列表

| 插件名称 | 目录 | 简介 | 下载 |
| :--- | :--- | :--- | :--- |
| **WeRead AI 伴读助手** | [`weread-ai-companion/`](./weread-ai-companion/) | 微信读书网页版，实时捕获最近一条笔记划线（直线波浪线马克笔），侧边栏向自定义 AI （需要使用自定义的aiapikey）提问，并一键写回划线笔记 | [weread-ai-companion-v0.4.0.zip](https://github.com/selfr7/chrome-extensions/releases/download/weread-ai-companion-v0.4.0/weread-ai-companion-v0.4.0.zip) |

## 安装方式（开发者模式）

只安装一个插件：

1. 点击上表「下载」列中的压缩包（也可到 [Releases](https://github.com/selfr7/chrome-extensions/releases) 下载）。
2. 解压 zip。
3. 打开 Chrome，访问 `chrome://extensions/`。
4. 开启右上角 **开发者模式**。
5. 点击 **加载已解压的扩展程序**，选择解压后含有 `manifest.json` 的插件文件夹（例如 `weread-ai-companion`）。

需要阅读或修改全部源码时，克隆本仓库，再对对应子目录执行同样的加载步骤。开发时如果只想拉取某一个插件目录，可以用 Git sparse checkout。

## 打包与发布

在仓库根目录执行：

```bash
python3 scripts/package-extensions.py
```

脚本会扫描根目录下每个含 `manifest.json` 的插件目录，按清单里的 `version` 生成 `dist/<目录名>-v<版本>.zip`（当前为 `dist/weread-ai-companion-v0.4.0.zip`）。压缩包里是同名文件夹，解压后即可加载。`.DS_Store`、`Thumbs.db`、`.git` 以及其他隐藏文件不会打进包里。也可以只打包一个插件：

```bash
python3 scripts/package-extensions.py weread-ai-companion
```

发布新版本时，更新该插件 `manifest.json` 的 `version`，把上表的下载链接改成新文件名，然后推送标签 `<目录名>-v<版本>`（例如 `weread-ai-companion-v0.4.1`）。[打包工作流](.github/workflows/release-extensions.yml) 会生成 zip 并附到同名 GitHub Release 上。

## 隐私与免责声明

- 所有扩展均在用户本地浏览器运行，API Key 与阅读笔记等配置仅保存于浏览器本地存储（`chrome.storage.local`），详见 [PRIVACY.md](./PRIVACY.md)。
- WeRead AI 伴读助手会申请访问微信读书网页，以及你自行配置的 AI 接口（因此会请求访问所有网站的权限）。扩展不会用该权限去读取或修改其他网站的内容。
- 本仓库中的第三方辅助工具与对应网站官方（如微信读书 / 腾讯）无隶属关系。

## 许可

本仓库以 [MIT License](./LICENSE) 开源。
