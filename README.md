# 迹本 · TrailBook

记录每天做了什么，自动汇总成日报、周报、月报、季报和年报。本地优先，数据不离开你的电脑。

![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB)
![React](https://img.shields.io/badge/React-19-61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6)
![SQLite](https://img.shields.io/badge/SQLite-3-003B57)

[![下载最新版](https://img.shields.io/badge/%E2%AC%87%20%E4%B8%8B%E8%BD%BD%E6%9C%80%E6%96%B0%E7%89%88-Windows%20%C2%B7%20macOS-2ea44f?style=for-the-badge&logo=windows)](https://github.com/JinChengShi/TrailBook/releases/latest)

> 💾 Windows 10 / 11 x64，或 macOS 11+（Intel 与 Apple Silicon 通用）。Release 里提供四种包：**Windows 安装版**（推荐）、**Windows 便携版**（绿色免安装，单个 exe）、**MSI**（批量部署）、**macOS dmg**。
> 📖 **使用说明**：[docs/USAGE.md](docs/USAGE.md)
> 从安装、界面导览到记录、报告、模板、导出与备份，逐页配真实界面截图。第一次用建议先读这份。

## 为什么是「迹本」

工作记录真正的成本不在于写，而在于「把碎片攒成一份能交出去的汇报」。迹本只做两件事：

1. **记**：一句话、一个项目、几分钟工时，随手记下；
2. **攒**：按日 / 周 / 月 / 季 / 年自动聚合，套模板生成报告，可改、可定稿、可导出。

## 功能

| 模块 | 说明 |
| --- | --- |
| 今日速记 | 内容 + 类型（进展/成果/问题/计划/复盘）+ 项目 + 工时 + 标签，`Ctrl + Enter` 保存 |
| 时间线 | 今天/本周/本月/本季/本年/全部 区间切换，按类型、项目、关键词筛选，按日期分组 |
| 报告 | 五种周期一键聚合，Markdown 双栏编辑与实时预览，草稿 / 定稿状态 |
| AI 润色 | 兼容 OpenAI 协议的服务，把条目润色成通顺汇报，不虚构事实 |
| 导出 | Markdown / Word（.docx）/ PDF（系统 Edge 无头渲染）/ JSON 全量备份 |
| 统计 | 工时趋势、项目投入占比、记录类型分布 |
| 模板 | 每种周期一套可编辑模板，占位符驱动 |
| 项目 | 项目增删改、配色、归档，报告按项目分组 |

### 关键设计：报告是快照

生成报告时会把聚合结果写入 `report.content_md`。此后原始记录再怎么改，历史报告都不会被篡改——这是月报、季报、年报能长期可信的前提。

## 技术栈

| 层 | 选型 | 理由 |
| --- | --- | --- |
| 桌面壳 | Tauri 2 | 安装包约 10 MB，用系统 WebView2，内存占用低 |
| 前端 | React 19 + TypeScript + Vite 6 | 生态成熟，迭代快 |
| 样式 | Tailwind CSS 4 | 原子化，无需额外设计系统 |
| 存储 | SQLite（`tauri-plugin-sql`） | 时间区间聚合天然适合 SQL，单文件易备份 |
| 图形 | 手写 SVG / CSS | 避免为几张图引入图表库 |
| Word | `docx`（按需懒加载） | 原生 Word 结构，中文字体正常 |
| PDF | Edge / Chrome 无头模式 `--print-to-pdf` | 排版保真，零额外依赖 |
| AI | Rust `reqwest` 调用 OpenAI 兼容接口 | 绕过 WebView 的 CORS 限制 |

## 环境要求

- Node.js ≥ 20（开发时用 24 验证）
- Rust stable
- Windows：`x86_64-pc-windows-msvc` + Visual Studio Build Tools（含 C++ 桌面开发组件）+ WebView2 运行时（Win11 自带，Win10 多数已随 Edge 安装）
- macOS：Xcode Command Line Tools（`xcode-select --install`），WebView 为系统自带 WKWebView

## 开发

```bash
npm install
npm run app:dev        # 启动 Vite + Tauri 窗口（带热更新）
```

仅调界面可只跑 `npm run dev`，浏览器打开 http://localhost:1420 —— 此时数据库接口不可用。

## 构建

```bash
npm run app:build                  # 生成 exe + 安装包（msi / nsis）
npm run app:build -- --no-bundle   # 只生成可执行文件
```

macOS 需在 macOS 上构建（交叉编译不了 dmg）：

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run tauri build -- --target universal-apple-darwin   # 产出 .app 与 .dmg
```

仓库内的 `.github/workflows/release.yml` 会在 push `v*` tag 或手动触发时，用 GitHub 的 Windows / macOS runner
并行构建四个包（exe 安装版、msi、便携版、macOS 通用 dmg），自动上传到对应 Release；Release 不存在时会自动创建。

产物位置：

- 可执行文件：`src-tauri/target/release/trailbook.exe`
- 安装包：`src-tauri/target/release/bundle/`
- macOS 通用包：`src-tauri/target/universal-apple-darwin/release/bundle/dmg/`

> `target/debug/trailbook.exe` 是开发模式产物，它会去请求 `http://localhost:1420`，**不能直接双击运行**。要独立运行请用 release 版本。

## 数据存储

应用数据目录：

```
Windows  %APPDATA%\app.trailbook.desktop\trailbook.db
macOS    ~/Library/Application Support/app.trailbook.desktop/trailbook.db
```

SQLite 使用 WAL 模式，运行中会有 `.db-wal` / `.db-shm` 伴生文件；备份时请先关闭应用。

### 表结构

| 表 | 用途 |
| --- | --- |
| `entry` | 工作条目：时间、类型、内容、项目、工时 |
| `project` | 项目：名称、配色、排序、归档 |
| `tag` / `entry_tag` | 标签及关联 |
| `template` | 各周期报告模板 |
| `report` | 报告快照：周期、正文、状态、条目数 |
| `setting` | 键值配置（含 AI 配置） |

迁移脚本在 [`src-tauri/src/lib.rs`](src-tauri/src/lib.rs)，首次启动自动执行。

## 报告模板

模板用占位符控制排版，可在「设置 → 报告模板」按周期类型分别编辑：

| 占位符 | 含义 |
| --- | --- |
| `{{title}}` | 报告标题 |
| `{{range}}` | 周期描述 |
| `{{count}}` | 条目数 |
| `{{minutes}}` | 累计工时 |
| `{{active_days}}` | 有记录的天数 |
| `{{summary}}` | 自动生成的概览段落 |
| `{{highlights}}` | 成果条目列表 |
| `{{by_project}}` | 按项目分组的进展 |
| `{{issues}}` | 问题与风险 |
| `{{next}}` | 下期计划 |

## AI 配置

「设置 → AI 润色」填写三项即可，接口需兼容 OpenAI 的 `/chat/completions`：

| 服务 | 接口地址 | 模型示例 |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` |
| 本地 Ollama | `http://localhost:11434/v1` | `qwen2.5:14b` |

API Key 以明文保存在本机 SQLite（`setting` 表），不会上传到任何第三方，只有被润色的报告正文会发送给你配置的接口。

## 部署到其他机器

| 场景 | 需要拷贝 |
| --- | --- |
| 换自己的电脑 | `trailbook.exe` + `trailbook.db`（应用关闭后拷贝） |
| 分发给他人 | `bundle/` 下的 `_x64-setup.exe`（NSIS 安装包，缺 WebView2 会自动下载） |

## 目录结构

```
TrailBook/
├── src/                     前端
│   ├── components/          UI 组件、图标、图表、记录表单
│   ├── pages/               今日 / 时间线 / 统计 / 报告 / 项目 / 模板 / 外观 / 设置
│   ├── db/                  SQLite 访问层
│   └── lib/                 周期计算、报告渲染、导出、AI、打印样式
├── src-tauri/               桌面壳
│   ├── src/lib.rs           插件注册、数据库迁移、自定义命令
│   └── tauri.conf.json      窗口与打包配置
├── docs/                    文档
│   ├── USAGE.md             使用说明（面向使用者）
│   └── images/              界面截图
├── app-icon.png             图标源文件
└── dist/                    前端构建产物（由 Vite 生成）
```

## 路线图

- [ ] 记录支持富文本 / 代码块
- [ ] 定时提醒与每日补记
- [ ] 报告定时自动生成
- [ ] 多设备同步（可选端到端加密）
- [ ] 按客户 / 项目维度出账单
