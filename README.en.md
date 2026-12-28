# ChatDSH

<p align="center">
  <img src="docs/assets/hero.svg" alt="ChatDSH — a first-class Chat mode for DeepSeek Harness" width="100%">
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
  <a href="README.md">简体中文</a> · <strong>English</strong>
</p>

ChatDSH (package name `dshbetterchat`) is a chat plugin for **DeepSeek Harness (DSH)**. It adds a **Chat** mode beside Agent conversations: talk to a model the way you would on the DeepSeek website, sending only chat messages and the capabilities you explicitly enable in the composer — no tools, skills, or agent context. It does not create a session or take an icon in the plugin panel.

> **Unofficial project.** ChatDSH is not affiliated with, endorsed by, or sponsored by DeepSeek. The DeepSeek name and whale mark belong to their owner; the brand artwork appears here only to keep the Chat page visually consistent with the DSH client.

![ChatDSH interface screenshot](docs/assets/interface-en.png)

*Figure 1: actual interface screenshot (sample conversation data). The left column holds the Agent / Chat switch, local history and search; the main column shows the model picker, transcript, source list and the Deep thinking / Web search / Rich reply controls under the composer. The UI follows the DSH theme and platform.*

[Features](#features) · [Install](#install) · [How it works and privacy](#how-it-works-and-privacy) · [Development and build](#development-and-build) · [License](#license)

## Features

![Deep thinking, web search and rich reply feature cards](docs/assets/features.svg)

*Figure 2: three core capabilities — per-conversation thinking effort, model-driven web search with numbered sources, and optional OpenUI rich replies.*

- **A first-class Chat mode** — an `Agent | Chat` switch sits above New Session in the sidebar and at the top of Chat's own left column. Choosing Chat opens the Chat main panel and collapses the Agent column; choosing Agent or any session returns to the previous view and restores the Agent column to the state it had before Chat. This is DSH's own panel switch: no overlay, no second window, and no extra session.
- **The same two-column shell as Agent** — Chat's left column carries the brand row, mode switch, New session, search box and local history grouped by date; the right column carries the conversation title, model picker, transcript and composer. The left column resizes by dragging its edge (220–460px, default 280px) and collapses; the conversation always keeps at least 360px. Width and collapsed state are remembered. Hovering a history row or moving keyboard focus into it reveals in-place rename, pin and delete actions.
- **Shared model configuration** — Chat reads the same model catalog as Agent, so one setup under **Settings → Models** serves both. Each conversation keeps its own thinking effort, web-search switch and Rich reply switch.
- **Deep thinking** — a slider under the composer covers every level the model declares (Off, Low, High, Max for the bundled DeepSeek models). New chats start with it on at **High**. The reasoning block opens while the model thinks; folding it shows a one-line preview of the latest completed paragraph, and once the answer starts it folds to a header with the measured thinking time and can be reopened at any time.
- **Web search** — on by default in a new chat and toggleable per conversation. With it on, the model decides whether to search, what to search for, and which pages to read through the `web_search` and `web_fetch` tools. Sources are deduplicated by URL and numbered consistently across the whole reply; a source list below the answer marks the sources actually referenced as **Cited**. Queries, the site being read and the source count update live.
- **Rich reply (OpenUI)** — integrates [OpenUI](https://www.openui.com). This opt-in switch beside Web search asks the model to answer with an OpenUI program, which the bundled official OpenUI renderer and chat component library draw as cards, tables, charts, diagrams and suitable images. It changes how the whole reply is rendered rather than bolting components onto prose; when an answer does not fit, it falls back to the normal Markdown renderer. It adds roughly 14k tokens of prompt per request and grows the client bundle to about 4.6 MB (`client.js` is included in the repository and needs no separate download).
- **Markdown, formulas and files** — the plugin's own Markdown renderer draws nested lists, task lists, aligned tables, images, quotes and code with syntax highlighting (34 common languages, plus a wrap toggle), and KaTeX typesets formulas. Text attachments (up to 4 files, 64K characters each) can be added with the paperclip, dropped onto the composer, or pasted; files that are too large or unreadable are skipped with an explanation.
- **Versions, titles and usage** — editing a sent question regenerates the replies after it while keeping the replaced question and every reply that followed as switchable versions; regenerating a reply keeps the previous answer as a version too. The same model summarizes conversation titles automatically. One quiet line under the composer shows context usage, cumulative token consumption and estimated cost, with a full breakdown on expand.

### Rich reply (OpenUI) example

![Rich reply example screenshot](docs/assets/rich-reply-en.png)

*Figure 3: a rich reply example in the actual interface (sample data). A rich-reply message is presented as an OpenUI Card, rendered by the plugin's OpenUI renderer with KPI blocks, a bar chart and follow-up suggestions.*

For detailed behaviour, configuration options and known limitations, see [docs/DETAIL.md](docs/DETAIL.md) (Chinese and English).

## Install

### Requirements

- DeepSeek Harness `^0.3.0-rc.4 || ^0.4.0-rc.1` (declared in `engines.dsh`; developed and tested against DSH 0.4.0-rc.1).
- At least one model provider configured under **Settings → Models** in DSH.
- Optional: a web search provider configured under **Settings → Plugins → Web search and fetch**, otherwise web search cannot return results.
- Installing from npm or GitHub needs no Node.js and no build step. Building from source needs Node.js 18 or newer.

### Install from npm (recommended)

In DSH, open **Plugins → Add plugin → Install a third-party plugin**, enter `dshbetterchat`, and confirm. Or use the CLI:

```bash
dsh plugin --profile web add dshbetterchat
```

To pin this version: `dshbetterchat@1.22.0`.

### Install from GitHub

1. In DSH, open **Plugins → Add plugin → Install a third-party plugin**.
2. Enter `github:Unders7/ChatDSH` (or the repository address `https://github.com/Unders7/ChatDSH`) and confirm. To pin this release, use `github:Unders7/ChatDSH#v1.22.0`.
3. Open a new session or refresh. An **Agent | Chat** switch appears above New Session in the sidebar; choose **Chat**.

Or install from the DSH command line:

```bash
dsh plugin --profile web add github:Unders7/ChatDSH
```

The repository already contains the built `client.js`, so installation does not run the source build. To update, install the newer spec the same way; a Git installation is not updated automatically.

### Install from a local checkout

```bash
git clone https://github.com/Unders7/ChatDSH.git
cd ChatDSH
npm ci
node build-vendor.mjs && node build.mjs --assemble
```

Then open **Plugins → Add plugin → Install a third-party plugin**, enter the absolute path of the checkout, and confirm. DSH links this directory into its profile, so keep it in place: moving or deleting it breaks the plugin. `node_modules` is only needed for rebuilding.

## How it works and privacy

![ChatDSH request and data flow](docs/assets/architecture.svg)

*Figure 4: request and data flow between the browser UI, the DSH host, and the configured model and search providers.*

- **Local first** — conversation history, unsent drafts, attachments, versions kept by edit/regenerate, and display preferences such as sidebar width and the Rich reply switch live in browser `localStorage` under `dsh-chat.*` keys. The plugin does not copy them into DSH sessions and runs no server of its own; clearing site data or switching browsers removes them.
- **Requests go only to configured providers** — chat requests go from the DSH host to the model provider configured in DSH. With web search enabled, queries go to the configured search provider and the model may fetch pages over the network. API keys stay in DSH settings; the plugin neither sends them to the browser nor stores them. Attached text files are sent with the message to the selected model provider.
- **No telemetry** — the plugin has no analytics or usage reporting. Client error reports go to the DSH host log; they are also appended to a separate file only when a `diagLog` path is explicitly set in the plugin configuration.
- **Host routes** — `/api/dsh-chat.catalog`, `/api/dsh-chat.stream`, `/api/dsh-chat.title` and `/api/dsh-chat.diag` are registered on the authenticated `ctx.connection.fetch` registry; none is an anonymous endpoint. A chat request carries only the current conversation's messages and the capabilities enabled for that turn. The plugin registers no Agent tools or skills.

## Development and build

`client.js` is generated and should not be edited by hand. `client.src.js` is the plugin source; `vendor-entry.js` is the entry for the OpenUI renderer and component library (the official chat library for new replies plus the general-purpose library for replies saved before the switch, each with `Accordion` replaced by the plugin's own implementation and the plugin's `Diagram` component added). `diagram.js` holds that component's layout and SVG drawing. `build.mjs` inlines the vendor bundle, the library stylesheet and KaTeX's stylesheet (with its woff2 fonts as data URLs) into one module. `client.js` is committed to the repository.

```bash
npm ci
node build-vendor.mjs && node build.mjs --assemble   # also works under a confined sandbox
npm test                                             # DSML parser and integration tests
```

In a normal terminal `npm run build` works too. If esbuild's JavaScript API cannot spawn its service process, use the two-step build above: `build-vendor.mjs` produces `vendor.bundle.cjs`, then `build.mjs --assemble` assembles the client bundle.

| Path | Purpose |
|---|---|
| `client.src.js` / `client.js` | browser source / generated single-file bundle |
| `index.js` | host routes, model catalog and streaming chat |
| `search.js` / `dsml.js` | web search and page fetching, DSML tool-call parsing |
| `vendor-entry.js` / `diagram.js` | OpenUI rich-reply entry and the Diagram component |
| `build.mjs` / `build-vendor.mjs` | inlining, assembly and cross-platform esbuild lookup |
| [docs/DETAIL.md](docs/DETAIL.md) | detailed behaviour, configuration and limitations (Chinese and English) |
| [tools/gen-notices.mjs](tools/gen-notices.mjs) | generates the third-party notices from the esbuild metafile |

For bugs and feature requests, please use [GitHub Issues](https://github.com/Unders7/ChatDSH/issues).

## License

ChatDSH is **source-available**, not OSI open source, under the [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE): the MIT grant does not apply to the excluded parties and uses defined in Section 2. The full terms are in [LICENSE](LICENSE). Copyright (c) 2026 unders7.

Third-party components in the browser bundle remain under their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full list and license texts. React and React DOM come from the DSH host and are not included in this repository's bundle.

## Directory listing

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information on that site.

---

<p align="center">
  Made for <a href="https://github.com/Unders7/ChatDSH">DeepSeek Harness</a> · <a href="https://github.com/Unders7/ChatDSH">github.com/Unders7/ChatDSH</a>
</p>
