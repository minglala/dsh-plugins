# dsh-plugins

Personal [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh) plugin monorepo.

每个插件一个独立子包，互不耦合；根目录只放共享约定与开发说明。

## 插件

| 包 | 版本 | 说明 |
| --- | --- | --- |
| [`dsh-jev-verify`](packages/dsh-jev-verify) | 0.9.3 | Jev（TypeSafe System One）判定模型接入：7 个工具 + 自动护栏 + 用量面板。**含严格完整答案校验、错误分类与配置隔离、全链路取消传播、统一硬预算、跨进程原子持久化与统一脱敏。** |
| [`aegis`](packages/aegis) | 2.17.0-dsh.8 | Aegis Method Pack 的 DSH 专用裁剪调优版：静态精简 `systemPrompt.section` 路由、会话/目录双重隔离、外部副作用预检、验收证据追踪、重构行为保持与配置校验。 |

## 安装

每个插件有独立的发布分支（分支根目录就是插件包本体，由 `git subtree split` 从 `packages/<name>` 同步），安装与更新都指向发布分支，不要用 `#main&path:` 子目录形式：DSH 桌面端检查更新时只读分支根目录、不解析 monorepo 子目录，会把版本误读为 commit SHA 并拒绝安装。

```sh
dsh plugin --profile <profile> add "github:minglala/dsh-plugins#release/dsh-jev-verify"
dsh plugin --profile <profile> add "github:minglala/dsh-plugins#release/aegis"
```

更新：`dsh plugin --profile <profile> update <插件名>`。

## 结构

```
packages/
  dsh-jev-verify/        # 插件本体（lib/ 为 ESM 源码，无构建步骤）
    lib/                 # 运行时代码
    client/              # 浏览器端注入
    bench/               # 基准与端到端脚本
    docs/                # 证据与截图
    examples/            # 示例
    scripts/             # 维护脚本
    test/                # 测试
  aegis/                 # Aegis DSH 专用分叉包（无构建步骤）
    extensions/dsh/      # DSH Cordis 适配器与路由引导
    skills/              # 23 个核心方法论技能
    scripts/             # aegis-doctor.py 与工作区脚本
    test/                # DSH 适配器单元测试
```

## 开发约定

- **无构建**：`lib/` / `extensions/` 是可直接运行的 ESM，改完即生效（需重启 DSH 进程）。
- **本地联调**：把 `packages/<name>` 软链或复制到
  `~/.dsh/profiles/<profile>/node_modules/<name>`，在
  `cordis.patch.yml` 里按包内 `cordis.patch.yml` 的写法插入。
- **改完必须重启 DSH**：插件在宿主启动时装配，刷新页面不够。
- **发布同步**：在 `main` 上改完某插件后，必须把子目录同步到它的发布分支，桌面端才能检查到更新：`git subtree push --prefix=packages/<name> origin release/<name>`。

## 来源与许可

- `dsh-jev-verify` 源自 [xienda/dsh-jev-verify](https://github.com/xienda/dsh-jev-verify)（MIT）。
- `aegis` 源自 [GanyuanRan/Aegis](https://github.com/GanyuanRan/Aegis)（MIT）。
本仓库保留原始 `LICENSE` 与版权声明，修改部分见各包的 `CHANGELOG.md`。
