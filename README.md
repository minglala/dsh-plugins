# aegis (DSH Fork)

DeepSeek Harness（DSH）专用精简与调优分叉版，基于 [GanyuanRan/Aegis](https://github.com/GanyuanRan/Aegis) `2.17.0`（MIT）。

## 相对上游的核心改进

1. **静态精简系统提示注入（KV Cache 友好）**：通过 `ctx.systemPrompt.section` 挂载 `aegis-routing`（默认 `order: 950`），替代 `systemPrompt.context`，避免宿主重启或动态上下文变化时在对话历史中重复追加 `<AEGIS_DSH_ROUTING_BOOTSTRAP>`；默认开启 `compactBootstrap: true`（保留完整路由与 `Route: fast-path` 契约，体积缩减约 42%）。
2. **会话与技能目录双重隔离**：除 `origin === "subagent"` 外，自动跳过 `parentSession`、`delegationDepth > 0`、`excludeSessionPrefixes`（默认 `msgw-`、`mnemon-`）以及 `excludeWorkspaces` 命中的非编码/IM 网关会话；开启 `filterSkillsInExcludedSessions: true` 时在对应会话的技能列表中同样隐藏目录（无上下文调用时 fail-open）。
3. **Skill 目录裁剪与引用闭环**：`auto` 模式下默认隐藏已内联的 `using-aegis` 及维护技能 `update-aegis`（23 → 21 项），支持通过 `excludeSkills` 自定义裁剪；补齐 `dsh-tools.md`、`minimality-reference.md`、`adr-backfill-reference.md`，消除悬空 `docs/current/*` 引用。
4. **完整 DSH 工具与路径映射**：直注 `<aegis-workspace-helper>`（`scripts/aegis-workspace.py`）真实路径，明确区分 `subagent`（独立实现/审查干净上下文）、`workflow` 与 `subagent_fork`，补全 `todo_write`、`ask_user_question`、`create_goal`/`update_goal` 及文件/代码图谱/LSP 映射。
5. **Cordis 配置与四级回退**：支持直接在 `cordis.patch.yml` 中配置 `aegis-method-pack`；省略 `activationMode` / `tddMode` 时按 `cordis.patch.yml > AEGIS_* 环境变量 > ~/.config/aegis/config.toml > 默认值` 生效。
6. **DSH 专精维护与体积精简**：剔除非 DSH 宿主适配文件及冗余参考（包体约 610KB），`aegis-doctor.py` 支持 `--host-profile dsh` 校验 profile 注册状态。

## 安装

> 安装源是独立发布分支 `release/aegis`：该分支根目录就是 aegis 插件包本体（由 `git subtree split` 从 `packages/aegis` 同步）。不要改用 `#main&path:packages/aegis` —— DSH 桌面端检查更新时只读分支根目录、不解析 monorepo 子目录，会把版本误读为 commit SHA 并拒绝安装。

CLI 管理的 profile（Web / Headless）：

```bash
dsh plugin --profile web add "github:minglala/dsh-plugins#release/aegis"
```

Electron Desktop（使用宿主内置 `pnpm`，需保持 `package.json` 的 `dsh.profile.bundles` 包含 `"aegis"`）：

```bash
NODE="$HOME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe"
PNPM="$HOME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/pnpm/bin/pnpm.mjs"
cd "$HOME/.dsh/profiles/desktop"
"$NODE" "$PNPM" add "github:minglala/dsh-plugins#release/aegis"
```

## 配置示例（`cordis.patch.yml`）

```yaml
- id: aegis-method-pack
  config:
    # 省略 activationMode / tddMode 时自动回退到 AEGIS_* 环境变量或 ~/.config/aegis/config.toml
    # activationMode: auto # auto | explicit
    # tddMode: off         # off | auto
    compactBootstrap: true
    filterSkillsInExcludedSessions: true
    sectionOrder: 950
    hideUsingAegisInAuto: true
    excludeSkills:
      - update-aegis
    excludeSessionPrefixes:
      - msgw-
      - mnemon-
    excludeWorkspaces:
      - /path/to/im-workspace
```

## 测试与自检

```bash
npm run check
npm test
python scripts/aegis-doctor.py --json
python scripts/aegis-doctor.py --json --host-profile dsh
```

## 来源与许可

源自 [GanyuanRan/Aegis](https://github.com/GanyuanRan/Aegis)，保留原始 [LICENSE](LICENSE)（MIT）。改动记录见 [CHANGELOG.md](CHANGELOG.md)。
