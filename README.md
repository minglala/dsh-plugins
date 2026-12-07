# aegis (DSH Fork)

DeepSeek Harness（DSH）专用精简与调优分叉版，基于 [GanyuanRan/Aegis](https://github.com/GanyuanRan/Aegis) `2.17.0`（MIT）。

## 相对上游的核心改进

1. **静态系统提示注入**：通过 `ctx.systemPrompt.section` 挂载 `aegis-routing`（默认 `order: 950`），替代 `systemPrompt.context`，避免宿主重启或动态上下文变化时在对话历史中重复追加 `<AEGIS_DSH_ROUTING_BOOTSTRAP>`。
2. **会话与工作区作用域过滤**：除 `origin === "subagent"` 外，自动跳过 `parentSession`、`delegationDepth > 0`、`excludeSessionPrefixes`（默认 `msgw-`、`mnemon-`）以及 `excludeWorkspaces` 命中的非编码/IM 网关会话。
3. **Skill 目录裁剪与去重**：`auto` 模式下默认隐藏已内联的 `using-aegis` 及无 DSH Desktop 更新能力的 `update-aegis`（23 → 21 项），并支持通过 `excludeSkills` 自定义裁剪。
4. **完整 DSH 工具映射**：补齐 `TodoWrite → todo_write`、`Task tool → subagent / subagent_fork / workflow`、`AskUserQuestion → ask_user_question` 及常用文件/搜索/命令映射。
5. **Cordis 配置驱动**：支持直接在 profile 的 `cordis.patch.yml` 中配置 `aegis-method-pack`，无需修改包内源码。
6. **体积精简**：剔除非 DSH 宿主适配文件与测试/图片等冗余资产（包体从约 7.7MB 降至约 610KB）。

## 安装

CLI 管理的 profile（Web / Headless）：

```bash
dsh plugin --profile web add "github:minglala/dsh-plugins#main&path:packages/aegis"
```

Electron Desktop（使用宿主内置 `pnpm`，需保持 `package.json` 的 `dsh.profile.bundles` 包含 `"aegis"`）：

```bash
NODE="$HOME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe"
PNPM="$HOME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/pnpm/bin/pnpm.mjs"
cd "$HOME/.dsh/profiles/desktop"
"$NODE" "$PNPM" add "github:minglala/dsh-plugins#main&path:packages/aegis"
```

## 配置示例（`cordis.patch.yml`）

```yaml
- id: aegis-method-pack
  config:
    activationMode: auto # auto | explicit
    tddMode: off         # off | auto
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
```

## 来源与许可

源自 [GanyuanRan/Aegis](https://github.com/GanyuanRan/Aegis)，保留原始 [LICENSE](LICENSE)（MIT）。改动记录见 [CHANGELOG.md](CHANGELOG.md)。
