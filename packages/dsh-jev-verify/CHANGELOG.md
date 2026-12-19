# Changelog

本仓库对上游 [`xienda/dsh-jev-verify`](https://github.com/xienda/dsh-jev-verify) 的改动记录。
格式参考 [Keep a Changelog](https://keepachangelog.com/)，版本遵循 [SemVer](https://semver.org/)。

## [0.9.4] - 2026-12-20

### Added & Changed

- **DSH 0.3.x 插件配置 UI（`client/client.js`）**：向 `plugins.bundle.config`（key: `dsh-jev-verify`）注册展开式模型与端点配置表单（保留旧版 `settings.plugin.item` 兼容）。新增一键预设（TypeSafe Jev、Ollama 11434、本地端口 8765、Google Gemini Decision 2、OpenAI 兼容 Chat、HF NLI）、后端切换、URL + 独立端口联动输入与实时 `POST <endpoint>` 预览、Secret 状态与显式清除（`unset`）、可选数值清空转 `unset`、`cascade`/URL/端口/数值校验；保存时携带 `snapshot.revision` 并识别 `mutate()` 返回 `false`。仅 `providers.systemone.*` 同步顶层字段，非 System One 后端严格隔离。
- **Google Gemini Decisions API 后端（`lib/providers.js`、`lib/index.js`、`lib/types/index.d.ts`）**：新增 `google-decisions`（`https://generativelanguage.googleapis.com/v1beta/decisions`、`x-goog-api-key`、原生 `noul`/`choice`/`score`、`total_input_tokens`/`total_output_tokens` 映射、`confidenceKind: "calibrated"`），默认模型 `gemini-decision-2` 且防止顶层 `jev-latest` 泄露；保留 `onAttempt` 先行触发以维持硬预算门控。
- **Schema `volatile` 补齐与活跃端点展示（`lib/index.js`、`lib/providers.js`、`lib/dashboard.js`）**：为 `cascade`、`providers["google-decisions"].*`、`providers.*.timeoutMs`、`providers.huggingface.concurrency`、`autoGuard.*`、`dashboard.basePath` 补齐 `vol(...)` 标记；新增 `describeActive()` 并在 `jev_overview` 与 `/jev/api` 中如实报告当前生效后端、模型与端点。
- **密钥脱敏与测试（`lib/redact.js`、`test/google-decisions.test.mjs`、`test/client-config-ui.test.mjs`）**：新增 Google `AIza...` Key 脱敏规则与离线单元测试。

### Verified

- `npm --prefix packages/dsh-jev-verify run check`：通过。
- `npm --prefix packages/dsh-jev-verify test`：24/24 通过。
- `node packages/dsh-jev-verify/scripts/smoke-dashboard-entry.mjs`：10/10 断言通过。

## [0.9.3] - 2026-12-10

### Fixed & Changed

**第一批：判定正确性与链路可控性**
- **严格完整答案校验（`lib/providers.js`）**：新增并导出 `assertCompleteAnswers`，缺答、refusal、类型不符、choice 越界、score 非有限数/越界或少于 2 档、noul 超出 `[0, 1]` 均判定失败并结算租约，不再把不完整结果当成成功判定。
- **错误分类与级联边界（`lib/providers.js`）**：按 HTTP 状态精确区分可重试与终止错误；401/403/404/422/451 及取消立即终止级联，仅 408/429/5xx 与网络/超时可继续兜底，429 透传 `Retry-After` 提示；单后端重试失败保留原始 `providerStatus`。
- **Provider 配置与凭据隔离（`lib/providers.js`、`lib/index.js`）**：仅 `systemone` 继承顶层 `baseURL` / `model` / `apiKey` / `apiKeyEnv`；其他后端只读自身 `providers.<id>.*`；Hugging Face 改为逐问题独立请求与租约，任一失败整体失败且本地解析失败标记为不可重试。
- **全链路取消传播（`lib/index.js`、`lib/counsel.js`、`lib/batch.js`、`lib/triage.js`、`lib/guard.js`）**：`jev_choose`、`jev_batch`、`jev_verify`、`auto-triage`、`auto-guard` 均透传调用方 `AbortSignal` 与组内早停信号，取消不再被静默吞掉或继续发起剩余请求。

**第二批：统一硬预算、原子持久化与隐私脱敏**
- **统一逐次尝试硬预算（`lib/index.js`、`lib/usage.js`、`lib/providers.js`、`lib/dashboard.js`）**：每次真实 HTTP 请求前经 `accountAttempt` → `usage.begin()` 同步检查并记账一次 `attempt`，覆盖手动工具、`auto-triage`、`auto-guard`、`jev_providers(probe)`、`/api/try` 演练场与并发 fan-out，失败尝试同样入账并记入面板。
- **跨进程文件锁原子持久化（`lib/usage.js`）**：移除 3 秒节流与固定 `.tmp` 覆盖写；改用 `wx` 排他锁（30s 陈旧锁恢复、5s 超时 fail-closed）、锁内重读-检查-唯一 `pid.uuid.tmp` 原子替换；修复 `settle()` 的 `costUs` 归零与 `typeCounts` 重复累加，非 `systemone` 诚实记 `0` 成本，保持跨 `MAX_RECENT` 单调 `sessionCalls`。
- **统一隐私脱敏（`lib/redact.js`、`lib/usage.js`、`lib/dashboard.js`、`lib/index.js`、`lib/providers.js`）**：新增 `redactText` 脱敏 Bearer/Basic 凭据、key=value 密钥、`sk-`/`gh*`/JWT 与邮箱/电话（保留无 `+` 号时间戳），覆盖 `jev-usage.json`、`jev-roll.jsonl`、`jev_overview`、`jev_usage`、HTTP 错误与 Provider 异常信息。

### Verified

- `npm --prefix packages/dsh-jev-verify run check`（覆盖 `lib/*.js` 与 `client/client.js`）：通过。
- `npm --prefix packages/dsh-jev-verify test`：15/15 通过（`test/regressions.test.mjs` 3 项 + `test/reliability.test.mjs` 12 项）。
- `node packages/dsh-jev-verify/scripts/smoke-dashboard-entry.mjs`：全部断言通过。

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
