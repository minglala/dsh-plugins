# dsh-plugins

Personal [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh) plugin monorepo.

每个插件一个独立子包，互不耦合；根目录只放共享约定与开发说明。

## 插件

| 包 | 版本 | 说明 |
| --- | --- | --- |
| [`dsh-jev-verify`](packages/dsh-jev-verify) | 0.9.1 | Jev（TypeSafe System One）判定模型接入：7 个工具 + 自动护栏 + 用量面板。**含跨进程刷新修复。** |

## 结构

```
packages/
  dsh-jev-verify/        # 插件本体（lib/ 为 ESM 源码，无构建步骤）
    lib/                 # 运行时代码
    client/              # 浏览器端注入
    bench/               # 基准与端到端脚本
    docs/                # 证据与截图
```

## 开发约定

- **无构建**：`lib/` 是可直接运行的 ESM，改完即生效（需重启 DSH 进程）。
- **本地联调**：把 `packages/<name>` 软链或复制到
  `~/.dsh/profiles/<profile>/node_modules/<name>`，在
  `cordis.patch.yml` 里按包内 `cordis.patch.yml` 的写法插入。
- **改完必须重启 DSH**：插件在宿主启动时装配，刷新页面不够。

## 来源与许可

`dsh-jev-verify` 源自 [xienda/dsh-jev-verify](https://github.com/xienda/dsh-jev-verify)（MIT）。
本仓库保留原始 `LICENSE` 与版权声明，修改部分见各包的 `CHANGELOG.md`。
