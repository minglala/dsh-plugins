# Changelog

本仓库对上游 [`xienda/dsh-jev-verify`](https://github.com/xienda/dsh-jev-verify) 的改动记录。
格式参考 [Keep a Changelog](https://keepachangelog.com/)，版本遵循 [SemVer](https://semver.org/)。

## [0.9.2] - 2026-12-09

### Fixed

- **发布分支版本号对齐**：安装源已改为独立发布分支 `release/dsh-jev-verify`。此前仅文档变更被同步到该发布分支、版本号仍停留在 0.9.1，DSH 桌面端按新 commit 提示更新，却又因更新后版本号未变化判定更新失败。本版无功能代码变更，仅把该文档变更正式升版发布。

## [0.9.1] - 2026-12-06

### Fixed

**用量面板跨进程不刷新（面板恒显示昨天的数据）**

`lib/usage.js` 的 `load()` 用 `if (loaded) return` 做一次性加载，而 `usage()`
是模块级单例——单例只在单个 Node 进程内成立。本机存在多个
`DeepSeek Harness.exe` 进程：

- agent 进程执行 `jev_decision` 等工具，`record()` → `save()` 持续写盘
- 面板进程挂载 `/jev/api/usage` 与 `/jev` 路由，`snapshot()` 只读内存 `daily`

面板进程启动后 `load()` 被永久短路，内存 `daily` 冻结在启动那一刻，于是：

- 「累计」恒等于启动当天（实为前一天）那一整天的量
- 「今日调用」恒为 0
- 而 `jev_usage` 工具同时报告实时正确值 → 一个文件，两套答案

#### 修复内容

| 位置 | 改动 |
| --- | --- |
| `reloadFromDisk()` | 新增。可重复调用，按天替换 `daily` 中的桶 |
| `refreshIfChanged(force)` | 新增。比对 `statSync().mtimeMs`，变化才重读，默认 1 秒节流 |
| `load()` | 改为只做首次加载，记录 `fileStamp` |
| `save()` | 写成功后回写 `fileStamp`；**写前强制合并他人写入** |
| `snapshot()` / `checkBudget()` | 入口调用 `refreshIfChanged()` |
| `record()` | 入口调用 `refreshIfChanged(true)` |
| `reset()` | 加 `suppressReload` 抑制标志，避免清空后被立刻读回 |
| `configure()` | 换文件时重置 `fileStamp` |

关键防线是 `save()` 写盘前先合并：否则面板进程一旦写入自己的记录，
就会用启动时的旧桶覆盖 agent 写下的全部真实数据——比不刷新更危险。

#### 验证

- `node --check lib/usage.js` 通过
- 隔离测试 9 项：跨进程刷新、反向覆盖防护、节流、缺文件容错
- 回归测试 7 项：`reset()` 语义、并发合并、真实账本读数
- 真实环境：面板与账本六项字段逐项一致；探针写入后面板**无需重启**自动跟上

### Changed

- `package.json` 版本 `0.9.0` → `0.9.1`
- `repository` / `homepage` / `bugs` 指向本仓库
- `author` 标注为仓库维护者

## 上游版本基线

初始导入基于 npm `dsh-jev-verify@0.9.0`（MIT，作者 `xienda`）。
上游未改动部分保持原样，版权声明见 `LICENSE`。
