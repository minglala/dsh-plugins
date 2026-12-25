# Changelog

本子包基于上游 [`GanyuanRan/Aegis`](https://github.com/GanyuanRan/Aegis) `2.18.0`（commit `dd04a8f`）分叉裁剪，专用于 DeepSeek Harness（DSH）。

## [2.18.0-dsh.1] - 2026-12-25

### Changed

- **接到上游 2.18.0**：DSH 适配层（静态路由、会话隔离、外部副作用预检、验收证据、行为保持重构、工具名映射）保持不变。上游 2.17.0 → 2.18.0 的技能差异只有 4 个文件，已合入：
  - `executing-plans` 与 `subagent-driven-development` 在收口前运行计划自身的 Verification / 验收检查，并把计划目标与计划级约束以文本交给实现子代理。
  - `finishing-a-development-branch` 在 `git worktree remove` 前列出被忽略文件（排除 `node_modules/`），只有用户明确同意才删除含工作记录或用户文件的 worktree；无答复或拒绝则保留。
- **未重跑上游实机门禁**：上游把这三处技能改动标为 `needs-verification`。本版只移植已发布文本，不声称补做了 Codex 实机证据。

## [2.17.0-dsh.8] - 2026-12-10

### Added

- **外部副作用行动预检（External Action Gate）**：新增
  [references/external-action-gate.md](skills/using-aegis/references/external-action-gate.md)，对远端/共享状态写入、发布部署、广泛删除、密钥暴露及第三方代码执行统一检查授权范围、影响面、可逆性与就绪证据。支持 `proceed | narrow | ask | stop`，重复同一已通过动作不重复弹卡；这是提示层决策辅助，不替代宿主审批、不增加强制拦截 Hook，也不要求每次普通提交都确认。
- **验收标准到验证证据追踪（Acceptance Evidence）**：在
  [verification-before-completion/SKILL.md](skills/verification-before-completion/SKILL.md)
  与 [expanded-closeout.md](skills/verification-before-completion/expanded-closeout.md)
  增加条件式 Acceptance Evidence 卡，把明确验收条件逐项映射到已执行测试、检查或可复现人工观察；未覆盖项必须标记 `needs-verification`，不能用测试数量、实现存在或全绿但无关的套件替代验收。并入现有完工回执，不新增报告所有者。
- **普通重构行为保持工作流**：新增
  [references/behavior-preserving-refactor.md](skills/using-aegis/references/behavior-preserving-refactor.md)，定义改前保留表面、基线证据、最小结构变换，以及改后同一输入/检查或差分对照。中高风险或弱覆盖重构输出 Behavior Preservation 卡；小范围且覆盖充分的重构只走普通回执。直接重构请求、规划、执行和收口均可触达，且不依赖任何可选宿主工具。

### Changed

- **入口接入而不新增目录项**：在 `using-aegis` 完整热路径与 DSH compact 引导中加入 External Action Gate 和行为保持重构的最短触发句；`executing-plans`、`finishing-a-development-branch`、`writing-plans`、`brainstorming` 按职责引用对应参考。技能目录仍为 23 项，无新增 description 常驻成本。
- **常驻引导预算保持**：通过压缩冗余措辞，compact bootstrap 实测 3,590 字符，仍低于既有 3,600 字符门槛；`Route: fast-path` 契约保留。

### Tests

- [test/dsh-adapter.test.mjs](test/dsh-adapter.test.mjs) 新增可达性与通用性门禁：两个参考文件存在、compact/full 热路径及执行/规划/收口入口可达、未覆盖验收不得关闭、参考不含 `codegraph_`/`lsp_`/DSH 专用命令等可选依赖。测试总数 11 -> 12；doctor 检查项 32 -> 34（新参考自动纳入）。

## [2.17.0-dsh.7] - 2026-12-10

### Reverted

- **撤回 dsh.6 的 CodeGraph/LSP 索引优先引导**：该引导把 `codegraph_explore` 设为排障/审查的默认首选，但其可用性依赖宿主项目已建索引，在未索引或非代码图谱环境下通用性不足。现移除 `dsh-tools.md` 的「Code Intelligence vs Text Search」强制选择顺序，以及 `systematic-debugging/SKILL.md`、`root-cause-tracing.md`、`receiving-code-review/SKILL.md` 三处图谱优先措辞，恢复为宿主无关的通用流程。`dsh-tools.md` 工具名映射表中 `codegraph_*` / `lsp_*` 的中性 `(when active)` 条目保留（仅说明工具存在，不强制首选）。

### Retained (from dsh.6)

- **workspace helper 真实路径消费**：[durable-work-guidance.md](skills/long-task-continuation/durable-work-guidance.md) 顶部路径替换约定保留。
- **高频技能 DSH 工具名本地化指针**：[executing-plans](skills/executing-plans/SKILL.md)、[requesting-code-review](skills/requesting-code-review/SKILL.md)、[subagent-driven-development](skills/subagent-driven-development/SKILL.md) 的映射指针保留。

## [2.17.0-dsh.6] - 2026-12-10

本版为**运行时行为增强**（作用于模型实际选工具与执行工作流，非测试/doctor 卫生项）。

### Changed

- **CodeGraph/LSP 索引优先于文本检索**：此前 `codegraph_*` / `lsp_*` 仅出现在工具名映射表，23 个技能正文零引导，模型排障/审查默认走多轮 grep。现：
  - [dsh-tools.md](skills/using-aegis/references/dsh-tools.md) 新增「Code Intelligence vs Text Search」选工具顺序：定位符号/理解流程先 `codegraph_status` → `codegraph_explore`（一次返回符号源码+调用边，含 grep 追不到的动态分派），未索引才 `codegraph_init`，`ops_grep` 仅用于非符号 token（错误串/配置键/日志字面量）；LSP 用于已知符号的诊断/重命名/格式化；编辑后 `codegraph_sync`。
  - [systematic-debugging/SKILL.md](skills/systematic-debugging/SKILL.md) 第 2 步 Identify owner、[root-cause-tracing.md](skills/systematic-debugging/root-cause-tracing.md) 根因追踪、[receiving-code-review/SKILL.md](skills/receiving-code-review/SKILL.md) YAGNI 用法核查三处工作流，改为优先用代码图谱追调用链/调用方，grep 降级为非符号锚点。
- **workspace helper 真实路径消费**：[durable-work-guidance.md](skills/long-task-continuation/durable-work-guidance.md) 顶部新增路径替换约定，明确 9 处 `python <aegis-workspace-helper>` 占位符一律替换为本轮引导 Tool Mapping 已注入的绝对路径，免去逐命令手工改路径，并提示无全局 python 时用 `load_workspace_dependencies`。

### Added

- **高频技能 DSH 工具名本地化指针**：在 [executing-plans](skills/executing-plans/SKILL.md)、[requesting-code-review](skills/requesting-code-review/SKILL.md)、[subagent-driven-development](skills/subagent-driven-development/SKILL.md) 三个直接含 `TodoWrite`/`Task tool` 原名的技能 frontmatter 后插入统一映射指针，模型加载具体技能时无需回查参考表即可得到 `todo_write`/`subagent`/`workflow`/`subagent_fork` 的对应关系与上下文隔离契约。

## [2.17.0-dsh.5] - 2026-12-10

### Fixed

- **清理技能正文异构宿主引用**：移除 `using-git-worktrees`（Codex 受管 worktree、`AGENTS.md`/`CLAUDE.md`）、`subagent-driven-development`（Codex `fork_turns`）、`receiving-code-review`（`CLAUDE.md` 措辞）共 4 处非 DSH 宿主引用，统一改为 DSH 的 `subagent_fork`、`CONTEXT-MAP.md`/`CONTEXT.md` 等本地语境；并在 Markdown 完整性测试的禁用词正则中加入 `Codex`、`CLAUDE.md`、`AGENTS.md`、`fork_turns` 作为永久门禁。
- **补齐 full 热路径缺失的完工路由触发器**：`using-aegis/SKILL.md` 第 4 条 Primary Routes 此前缺少 `verification-before-completion`，而 compact 引导已包含，存在方向性漂移；现补齐对齐。

### Added

- **compact/full 热路径防漂移测试**：新增测试断言 full `using-aegis` 正文的全部路由关键词（4 个主路由技能、`ui-ux-governance`、`Route: fast-path` 契约、实现门控三要素、grill 中英文关键词等）在 compact 引导中均有对应，防止两套手工并行文本静默分叉。
- **doctor 配置合法性校验（`dsh-config-validity`）**：`aegis-doctor.py --host-profile dsh` 新增零依赖的 `cordis.patch.yml` 缩进解析与配置校验——未知键、非法枚举、布尔/数字类型错误、列表结构错误直接判失败；`excludeWorkspaces` 路径在本机不存在仅作 advisory（`dsh-config-workspace-paths`，不判失败，兼容多机/未挂载场景），把 dsh.2 那类「配置写错静默失效」转为显式体检项。
- **doctor 技能动态扫描**：移除硬编码 `KEY_SKILLS`（原仅覆盖 8/23 个技能），改为扫描 `skills/*/SKILL.md` 目录，新增技能自动纳入体检（检查项由 17 增至 32）。

## [2.17.0-dsh.4] - 2026-12-09

### Fixed

- **发布分支版本号对齐**：安装源已改为独立发布分支 `release/aegis`（见 README）。此前仅文档变更被同步到该发布分支、版本号仍停留在 2.17.0-dsh.3，DSH 桌面端按新 commit 提示更新，却又因更新后版本号未变化判定更新失败。本版无功能代码变更，仅把该文档变更正式升版发布，使桌面端能正常完成更新校验。

## [2.17.0-dsh.3] - 2026-12-08

### Fixed

- **`Config` Schema 默认值遮蔽修复**：[extensions/dsh/index.js](extensions/dsh/index.js) 中 `activationMode` 与 `tddMode` 移除 Schema 层 `.default(...)`，修复未在 `cordis.patch.yml` 显式填写时 `AEGIS_ACTIVATION_MODE` / `AEGIS_TDD_MODE` 环境变量与 `~/.config/aegis/config.toml` 被恒定遮蔽的问题。
- **悬空文档与异构宿主引用清理**：补齐 [skills/using-aegis/references/minimality-reference.md](skills/using-aegis/references/minimality-reference.md) 与 [skills/using-aegis/references/adr-backfill-reference.md](skills/using-aegis/references/adr-backfill-reference.md)，修复排障、规划、ADR、完工收口技能及 [scripts/aegis-doctor.py](scripts/aegis-doctor.py) 中指向已裁剪 `docs/current/*`、`docs/adr/ADR-*`、`aegis-update.py` 的悬空路径。

### Changed

- **精简常驻路由引导（默认 `compactBootstrap: true`）**：剥离主会话无效门控块与重复原则说明，完整保留全部路由触发器与 `Route: fast-path` 契约，常驻引导体积从约 6,036 字符降至约 3,517 字符（缩减约 42%）；可通过 `compactBootstrap: false` 切回全量原文。
- **深化 DSH 工具与路径映射**：在引导中直接注入 `<aegis-workspace-helper>`（`scripts/aegis-workspace.py`）解析路径，明确区分 `subagent`（独立实现/独立审查强制干净上下文）、`workflow`（脚本化并行扇出）与 `subagent_fork`（显式继承上下文延续），并补充 `create_goal` / `get_goal` / `update_goal` 映射。
- **解耦宿主依赖导入**：[extensions/dsh/index.js](extensions/dsh/index.js) 改为动态解析 `@deepseek-ai/schemastery` 与 `@deepseek-ai/dsh-skill-filesystem`，支持脱离 `app.asar` 在普通 Node 环境直接导入与单测。
- **`scripts/aegis-doctor.py` 专精化**：移除 Kimi / Codex `AGENTS.md` 冗余逻辑，新增 DSH 适配文件校验及 `--host-profile dsh`（可选 `--dsh-profile-dir`）配置校验；重写 [skills/update-aegis/SKILL.md](skills/update-aegis/SKILL.md) 为 DSH 原生升级与自检指南。

### Added

- **非编码会话技能目录隔离（默认 `filterSkillsInExcludedSessions: true`）**：新增 `shouldSkipSkillList`，在 `provider.list(options)` 携带会话或工作区上下文且命中排除规则时返回空候选集（无上下文时 fail-open 保持全局/UI 目录完整，`provider.get()` 保持开放）。
- **DSH 工具与边界参考**：新增 [skills/using-aegis/references/dsh-tools.md](skills/using-aegis/references/dsh-tools.md)，系统定义 DSH 工具映射、子代理上下文隔离、Goal/Mnemon 与 `docs/aegis/` 边界及 Worktree/LSP 根目录边界。
- **扩展测试覆盖**：[test/dsh-adapter.test.mjs](test/dsh-adapter.test.mjs) 扩充至 9 组测试，覆盖 `index.js` Schema/装配/释放、精简与全量引导对比、目录过滤 fail-open、全量技能 Markdown 引用完整性扫描与 `aegis-doctor.py --host-profile dsh`。

### Removed

- 移除非 DSH 宿主工具映射参考 `copilot-tools.md`、`codex-tools.md`、`antigravity-tools.md`。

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
