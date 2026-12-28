# ChatDSH

<p align="center">
  <img src="docs/assets/hero.svg" alt="ChatDSH — 给 DeepSeek Harness 的独立聊天模式" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.0%20(source--available)-4D6BFE?style=flat-square" alt="License: MITNC-1.0 (source-available)"></a>
  <a href="https://www.npmjs.com/package/dshbetterchat"><img src="https://img.shields.io/npm/v/dshbetterchat?style=flat-square&color=4D6BFE" alt="npm version"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.4%20%7C%7C%20%5E0.4.0--rc.1-4D6BFE?style=flat-square" alt="DSH: ^0.3.0-rc.4 || ^0.4.0-rc.1"></a>
  <a href="https://github.com/Unders7/ChatDSH/releases/tag/v1.22.0"><img src="https://img.shields.io/badge/version-v1.22.0-4D6BFE?style=flat-square" alt="Version v1.22.0"></a>
  <img src="https://img.shields.io/badge/unofficial-plugin-7C5CFF?style=flat-square" alt="Unofficial plugin">
  <a href="https://github.com/Unders7/ChatDSH/stargazers"><img src="https://img.shields.io/github/stars/Unders7/ChatDSH?style=flat-square&color=4D6BFE" alt="GitHub stars"></a>
</p>

<p align="center">
  <strong>简体中文</strong> · <a href="README.en.md">English</a>
</p>

ChatDSH（包名 `dshbetterchat`）是给 **DeepSeek Harness（DSH）** 做的聊天插件：它在 DSH 客户端里加入一个与 Agent 并列的 **Chat（聊天）** 模式，像 DeepSeek 网页版一样直接和模型对话——只发送聊天消息和你在输入框里显式打开的能力，不带工具、技能或 Agent 上下文。它不占用会话树，也不是插件面板里的一个图标。

> **非官方项目。** ChatDSH 与 DeepSeek 没有隶属、背书或赞助关系。DeepSeek 名称与鲸鱼标识归其所有者；界面沿用该标识只为与 DSH 客户端保持视觉一致。

![ChatDSH 中文界面截图](docs/assets/interface-zh.png)

*图 1：真实界面截图（示例对话数据）。左侧是 Agent / 聊天切换、本地历史和搜索；右侧是模型选择、对话内容、来源列表，以及输入框下方的深度思考 / 联网搜索 / 富回答开关。实际界面会跟随 DSH 主题与平台变化。*

[功能亮点](#功能亮点) · [安装](#安装) · [工作原理与隐私](#工作原理与隐私) · [开发与构建](#开发与构建) · [许可](#许可)

## 功能亮点

![深度思考、联网搜索、富回答功能示意](docs/assets/features.svg)

*图 2：三个核心能力——按对话调整的深度思考档位、由模型决定的联网搜索与编号引用、以及可选的 OpenUI 富回答。*

- **独立的 Chat 模式** — 侧边栏 New Session 上方和 Chat 页面左栏顶部都有 `Agent | Chat` 切换。选择 Chat 会打开 Chat 主面板并收起 Agent 侧栏；选择 Agent 或任意会话会回到原来的界面，并恢复 Agent 侧栏进入 Chat 前的展开/收起状态。整个过程是 DSH 自己的面板切换，没有弹窗，也不会多出一个会话。
- **和 Agent 一样的双栏骨架** — Chat 左栏是品牌区、模式切换、新会话、搜索框和按日期分组的本地历史，右栏是对话标题、模型选择、消息流和输入框。左栏可拖动调宽（220–460px，默认 280px），也可收起；对话区始终保留至少 360px。宽度和收起状态会记住。鼠标移入或键盘聚焦历史行时可以原地重命名、置顶或删除。
- **模型配置共用** — Chat 直接使用 Agent 的模型目录，所以在 **设置 → 模型** 里配置一次即可；不同提供商和模型可以同时使用。每个对话保留自己的思考档位、联网搜索和富回答开关。
- **深度思考** — 输入框下方有一个档位滑动条，覆盖模型声明的全部档位（官方 DeepSeek 模型是 关闭 / 低 / 高 / 最高）。新对话默认开启并处于 **高**。模型思考时折叠区默认展开，收起后显示最新一段思考的首行预览；答案开始后折叠为一行思考耗时，可随时重新打开。
- **联网搜索** — 新对话默认打开，也可按对话关闭。打开后模型在 `web_search` 和 `web_fetch` 两个工具之间自行决定搜不搜、换什么词、读哪些网页；来源按 URL 去重并在整个回答里稳定编号，答复下方有可展开的来源列表，并给真正被引用的来源标上 **Cited**。检索词、正在阅读的站点和来源数量会实时显示。
- **富回答（OpenUI）** — 与 [OpenUI](https://www.openui.com) 集成。这个输入框旁的可选开关会要求模型用 OpenUI 程序回答，再由插件内置的官方 OpenUI 渲染器和官方 chat 组件库画出卡片、表格、图表、图示和合适的图片。这是整轮回答的渲染方式，不是额外拼接的组件；不适合时仍会退回普通 Markdown 渲染。它会增加约 14k token 的请求提示词，并让前端包体增大到约 4.6 MB（`client.js` 已内置，不需要另行下载）。
- **Markdown、公式与文件** — 插件自带 Markdown 渲染器：嵌套列表、任务列表、带对齐的表格、图片、引用、代码高亮（34 种常用语言，带换行开关）以及 KaTeX 公式。可附加文本文件（最多 4 个、每个 64K 字符），支持拖拽和粘贴到输入框，超出限制时会说明原因。
- **版本、标题与用量** — 编辑已发送的问题会重新生成后续回答，旧问题和旧回答作为可切换版本保留；重新生成回答也会保留上一版。标题由同一模型自动概括。输入框下方用一行显示上下文占用、累计 token 消耗和预估花费，展开可看完整明细。

### 富回答（OpenUI）示例

![富回答示例截图](docs/assets/rich-reply-zh.png)

*图 3：真实界面中的富回答示例（示例数据）。一条富回答消息以 OpenUI Card 呈现，插件用 OpenUI 渲染器画出 KPI 卡片、柱状图和可继续追问的建议。*

更细的行为、配置项和已知限制见 [docs/DETAIL.md](docs/DETAIL.md)（中英双语）。

## 安装

### 要求

- DeepSeek Harness `^0.3.0-rc.4 || ^0.4.0-rc.1`（写在 `engines.dsh` 中；当前按 DSH 0.4.0-rc.1 开发和测试）。
- 在 DSH 的 **设置 → 模型** 里配置好至少一个模型提供商。
- 可选：在 **设置 → 插件 → Web search and fetch** 里配置检索提供商，否则联网搜索无法返回结果。
- 从 npm 或 GitHub 安装不需要 Node.js 和构建步骤；从源码构建需要 Node.js 18 或更新版本。

### 从 npm 安装（推荐）

在 DSH 中打开 **插件 → 添加插件 → 安装第三方插件**，输入 `dshbetterchat` 并确认；也可以使用 CLI：

```bash
dsh plugin --profile web add dshbetterchat
```

固定到本版本：`dshbetterchat@1.22.0`。

### 从 GitHub 安装

1. 在 DSH 中打开 **插件 → 添加插件 → 安装第三方插件**。
2. 输入 `github:Unders7/ChatDSH`（或仓库地址 `https://github.com/Unders7/ChatDSH`）并确认。要固定到本版本，使用 `github:Unders7/ChatDSH#v1.22.0`。
3. 新开或刷新一个会话。侧边栏 New Session 上方会出现 **Agent | Chat** 切换，选择 **聊天** 即可进入。

也可以用 DSH CLI 直接安装：

```bash
dsh plugin --profile web add github:Unders7/ChatDSH
```

仓库已经包含构建好的 `client.js`，安装时不会运行源码构建。更新时按同样的方式安装新的版本规格；通过 Git 安装的副本不会自动更新。

### 从本地仓库安装

```bash
git clone https://github.com/Unders7/ChatDSH.git
cd ChatDSH
npm ci
node build-vendor.mjs && node build.mjs --assemble
```

然后在 DSH 中打开 **插件 → 添加插件 → 安装第三方插件**，输入这个目录的绝对路径并确认。DSH 会把这个目录链接进 profile：不要移动或删除它，否则插件会失效。`node_modules` 只在重新构建时需要。

## 工作原理与隐私

![ChatDSH 请求与数据流](docs/assets/architecture.svg)

*图 4：浏览器界面、DSH 宿主和模型/检索服务商之间的请求与数据流。*

- **本地优先** — 对话历史、未发送的草稿、附件、编辑/重新生成产生的版本，以及侧栏宽度、富回答开关等显示偏好，都保存在浏览器的 `localStorage`（`dsh-chat.*`）里。插件不会把它们写进 DSH 会话，也没有自己的服务端；清除站点数据或换一个浏览器就会丢失。
- **请求只发往已配置的服务商** — 聊天请求由 DSH 宿主发往你在 DSH 中配置的模型提供商；启用联网搜索时，检索词发往你配置的检索提供商，模型可能继续抓取网页。API Key 留在 DSH 设置中，插件既不会把它发给浏览器，也不会自己保存。附件文本会随消息发给所选模型提供商。
- **没有遥测** — 插件没有分析或统计上报。客户端错误报告写入 DSH 宿主日志；只有在插件配置里显式设置 `diagLog` 路径时，才会额外追加到那个文件。
- **宿主路由** — `/api/dsh-chat.catalog`、`/api/dsh-chat.stream`、`/api/dsh-chat.title`、`/api/dsh-chat.diag` 都注册在带认证的 `ctx.connection.fetch` 上，不使用匿名接口。聊天请求只携带当前对话的消息和本轮打开的能力；插件不注册任何 Agent 工具或技能。

## 开发与构建

`client.js` 是生成文件，不要手改。`client.src.js` 是插件源码，`vendor-entry.js` 是 OpenUI 渲染器和组件库入口（新版回答使用官方 chat 库，旧版回答继续使用通用库；两者都把 `Accordion` 换成插件自己的实现，并加入 `Diagram` 组件），`diagram.js` 负责该组件的布局与 SVG 绘制，`build.mjs` 再把 vendor 包、组件库样式和 KaTeX 样式（连同 woff2 字体）内联成单个模块。`client.js` 已提交进仓库。

```bash
npm ci
node build-vendor.mjs && node build.mjs --assemble   # 受限沙箱里也可用
npm test                                             # DSML 解析与集成测试
```

在普通终端中也可以直接运行 `npm run build`；如果 esbuild 的 JavaScript API 无法启动服务进程，就用上面的两步构建，先由 `build-vendor.mjs` 生成 `vendor.bundle.cjs`，再由 `build.mjs --assemble` 组装。

| 路径 | 作用 |
|---|---|
| `client.src.js` / `client.js` | 浏览器端源码 / 构建后的单文件 bundle |
| `index.js` | Host 路由、模型目录与流式对话 |
| `search.js` / `dsml.js` | 联网搜索与网页读取、DSML 工具调用解析 |
| `vendor-entry.js` / `diagram.js` | OpenUI 富回答入口与 Diagram 组件 |
| `build.mjs` / `build-vendor.mjs` | 内联、组装与跨平台 esbuild 查找 |
| [docs/DETAIL.md](docs/DETAIL.md) | 详细功能、配置和限制（中英双语） |
| [tools/gen-notices.mjs](tools/gen-notices.mjs) | 从 esbuild metafile 生成第三方声明 |

问题反馈和功能建议请使用 [GitHub Issues](https://github.com/Unders7/ChatDSH/issues)。

## 许可

ChatDSH 采用 [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)，属于 **source-available**，不是 OSI 意义上的开源许可证：MIT 授权不适用于该许可证第 2 节定义的排除方和用途，完整条款以 [LICENSE](LICENSE) 为准。版权行为 `Copyright (c) 2026 unders7`。

浏览器 bundle 中包含的第三方组件仍按各自许可证分发，完整清单和许可文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。React 和 React DOM 由 DSH 宿主提供，不包含在本仓库的 bundle 中。

## 收录

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

---

<p align="center">
  Made for <a href="https://github.com/Unders7/ChatDSH">DeepSeek Harness</a> · <a href="https://github.com/Unders7/ChatDSH">github.com/Unders7/ChatDSH</a>
</p>
