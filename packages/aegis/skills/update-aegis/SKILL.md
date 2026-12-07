---
name: update-aegis
description: "Use when the user says `aegis:update`, asks to update or upgrade an installed Aegis method-pack, wants the latest Aegis version, or asks whether Aegis is current on this host."
---

# Update Aegis (DSH)

Update and verify the installed Aegis Method Pack (`minglala/dsh-plugins` fork) in DeepSeek Harness (DSH).

This skill is host maintenance. Do not write `docs/aegis/` or edit the target project just because the user asked to update Aegis.

## Default Semantics

- Inspect the currently installed profile before modifying files.
- Never overwrite local uncommitted edits in a development checkout without explicit user approval.
- Do not perform silent background updates; only update on explicit user request.

## Update Paths

### 1. CLI-Managed DSH Profile (Web / Headless)

```bash
dsh plugin --profile <profile> add "github:minglala/dsh-plugins#main&path:packages/aegis"
```

### 2. DSH Desktop (Electron) Profile

Use the host's bundled Node and pnpm (keeping `"aegis"` registered in `package.json` under `dsh.profile.bundles`):

```bash
NODE="$HOME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe"
PNPM="$HOME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/pnpm/bin/pnpm.mjs"
cd "$HOME/.dsh/profiles/desktop"
"$NODE" "$PNPM" add "github:minglala/dsh-plugins#main&path:packages/aegis"
```

### 3. Local Development Checkout

If linked or copied from a local `dsh-plugins` clone, pull `main` in the checkout, update or sync the profile copy if needed, and inspect `git diff` / `npm test`.

## Post-Update Verification

Run from the installed `aegis` package root:

```bash
python scripts/aegis-doctor.py --json --host-profile dsh
```

For non-default DSH profile locations, pass `--dsh-profile-dir <profile-dir>`.

## Completion Evidence

Treat the update as complete only after doctor verification passes (`"ok": true`) and the updated version is confirmed. Report:

- selected DSH profile and update path used
- previous and current package version (from `package.json`)
- doctor verification result (`dsh-profile-registration` and adapter checks)
- reminder that **a DSH process restart is required** (Cordis plugins load at host startup; refreshing the UI alone does not reload `extensions/dsh/`)
