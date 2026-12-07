# Changelog

本子包基于上游 [`GanyuanRan/Aegis`](https://github.com/GanyuanRan/Aegis) `2.17.0`（commit `f533f606`）分叉裁剪，专用于 DeepSeek Harness（DSH）。

## [2.17.0-dsh.2] - 2026-12-08

### Fixed

- **`normalizeFsPath` 折叠冗余分隔符**：修复 `excludeWorkspaces` 在配置写法不规范时**静默失效**的问题。此前若用户在 `cordis.patch.yml` 中把路径写成双反斜杠（`C:\\Users\\...`）或含多余斜杠（`C:/a//b`），归一化结果会残留连续分隔符（`c://users//...`），与真实 `header.cwd`（`c:/users/...`）永不相等，导致目标工作区**不被排除且无任何报错**。现统一折叠为单分隔符，并保留 UNC 前缀的 `//` 以区别于盘符路径。
  - 影响范围：仅修正不规范输入的匹配结果；对规范路径在 714 个真实会话上 **A/B 对比零行为差异**。
  - 回归覆盖：[test/dsh-adapter.test.mjs](test/dsh-adapter.test.mjs) 新增用例，校验 6 种等价写法归一化一致、归一化幂等、配置错写仍能排除，以及同级目录（`QQ` vs `QQ2`）不被误杀。

## [2.17.0-dsh.1] - 2026-12-08

### Changed

- **路由注入改为静态系统前缀（KV Cache 友好）**：[extensions/dsh/bootstrap.js](extensions/dsh/bootstrap.js) 将 `ctx.systemPrompt.context(...)` 替换为 `ctx.systemPrompt.section({ name: "aegis-routing", order: 950, interpolate: false })`，消除 DSH 重启更换 Web GUI 端口或动态上下文刷新时在对话历史中反复重追加 `<AEGIS_DSH_ROUTING_BOOTSTRAP>` 的问题。
- **补全 DSH 工具映射**：将上游 `TodoWrite`、`Task tool (general-purpose)`、`AskUserQuestion` 及读写/检索/命令工具映射到 DSH 原生工具（`todo_write`、`subagent`/`subagent_fork`/`workflow`、`ask_user_question`、`ops_inspect_local_file`/`write`/`edit`/`ops_grep`/`ops_glob`/`ops_bash` 等）。
- **精简包体**：移除与 DSH 无关的多宿主适配器（`.claude-plugin`、`.codex`、`.cursor`、`.opencode`、`.windsurf`、`.codebuddy-plugin`、`pi`/`omp`）、测试/图片/基准等非运行资产（包体约 7.7MB 降至约 610KB），保留全部 23 个 `skills/`、核心 DSH 适配层与 `scripts/`（`aegis-doctor.py`、`aegis-workspace.py`）。

### Added

- **Cordis 配置与热过滤支持**：[extensions/dsh/index.js](extensions/dsh/index.js) 导出 Schemastery `Config`，可在 `cordis.patch.yml` 的 `aegis-method-pack` 下配置 `activationMode`、`tddMode`、`sectionOrder`、`hideUsingAegisInAuto`、`excludeSkills`、`excludeSessionPrefixes`、`excludeWorkspaces`。
- **非编码/子会话防护**：`shouldSkipBootstrap` 除 `origin === "subagent"` 外，增加 `parentSession`、`delegationDepth > 0`、`excludeSessionPrefixes`（默认 `["msgw-", "mnemon-"]`）与边界安全的 `excludeWorkspaces` 过滤。
- **Skill 目录去重与裁剪**：`auto` 模式下默认隐藏已内联的 `using-aegis` 与仅面向非 Desktop 宿主的 `update-aegis`（23 → 21 项），同时兼容数组与 `{ candidates, complete }` 两种发现结果形态。
- **单元测试**：新增 [test/dsh-adapter.test.mjs](test/dsh-adapter.test.mjs) 覆盖过滤边界、section 注入、目录裁剪与配置优先级。

### Removed

- 移除 [extensions/dsh/index.js](extensions/dsh/index.js) 中未使用的 `agents` 服务依赖声明。
