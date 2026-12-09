# DeepSeek Harness (DSH) Tool Mapping

Aegis skills use Claude Code tool names by default. When running inside DeepSeek Harness (DSH), map those references to the active DSH tools below. Resolve exact names and schemas against the live session's tool list.

## Core Tool Mapping

| Skill reference | DeepSeek Harness (DSH) equivalent |
|---|---|
| `Skill` tool | `skill` |
| `TodoWrite` | `todo_write` |
| `AskUserQuestion` | `ask_user_question` (or `messenger_ask` in IM gateway sessions) |
| `Read` | `ops_inspect_local_file` (or `read_image` for images) |
| `Write` | `write` |
| `Edit` | `edit` |
| `Grep` | `ops_grep` |
| `Glob` | `ops_glob` |
| `Bash` / shell | `ops_bash` |
| `WebSearch` / `WebFetch` | `web_search` / `web_fetch` |
| Code intelligence (when active) | `codegraph_explore` / `codegraph_status`, `lsp_diagnostics` / `lsp_symbols` / `lsp_format` / `lsp_rename` |
| Final user file handoff | `present` |

## Subagent Context & Reviewer Dispatch

Aegis keeps reviewer and implementer prompts in skill-local templates (such as `skills/requesting-code-review/code-reviewer.md`, `skills/subagent-driven-development/implementer-prompt.md`, `spec-reviewer-prompt.md`, and `code-quality-reviewer-prompt.md`).

Choose the DSH delegation tool according to context inheritance:

| Need | DSH tool | Context inheritance |
|---|---|---|
| Independent implementer, spec/code reviewer, or bounded read-only research | `subagent` | **Fresh isolated context** (default and mandatory for independent review/implementation) |
| Scripted multi-item or staged parallel fan-out | `workflow` | Fresh per-branch subagents orchestrated in JS |
| Follow-up analysis or review that explicitly depends on prior turns | `subagent_fork` | Inherits all completed turns (never use for blind/independent review) |

When dispatching with a skill-local prompt template:

1. Read the template and fill every placeholder (`{BASE_SHA}`, `{WHAT_WAS_IMPLEMENTED}`, etc.).
2. Pass a compact `SubagentContextPacket` — never paste full session transcripts or raw logs.
3. Frame the `prompt` parameter as an explicit task directive:

```text
Your task is to perform the following. Follow the instructions below exactly.

<agent-instructions>
[filled prompt content from the skill-local template]
</agent-instructions>

Execute this now. Output ONLY the structured response following the format specified above.
```

## Long-Task, Goal & Memory Boundaries

- **`create_goal` / `get_goal` / `update_goal` vs `long-task-continuation`**: `create_goal` registers a host-level multi-round continuation loop; `long-task-continuation` governs slice boundaries, checkpoints, drift checks, and `Attempt` / `Evidence` convergence. They complement each other without overlapping ownership.
- **`mnemon_document_*` vs `docs/aegis/`**: Use `mnemon_document_search` / `mnemon_document_create` / `mnemon_document_manage` for cross-session durable project knowledge. Keep `docs/aegis/` strictly lazy in target repositories — never write `docs/aegis/` files for Q&A, fast-path work, or global maintenance unless a durable repo-local work/spec/plan/ADR trail is explicitly warranted.

## Workspace, Worktree & LSP Boundaries

- **`working_directory` vs LSP root**: `working_directory` updates the default cwd for DSH file and shell tools, whereas DSH LSP servers (for example `dsh-lsp-actions` / `lsp_*`) stay bound to the session's initial workspace root. If work switches into a new Git worktree, verify tool root scope before trusting LSP diagnostics or workspace-wide renames.
- **Pre-write `TaskStartSnapshot`**: Capture baseline Git state via `ops_bash` read-only commands (`git rev-parse --show-toplevel`, `git rev-parse HEAD`, `git branch --show-current`, `git status --porcelain=v2 --branch`, `git worktree list --porcelain`) before making repository edits.

## `<aegis-workspace-helper>` Resolution

`scripts/aegis-workspace.py` ships inside the installed `aegis` method-pack package root. In `auto` mode, DSH's `aegis-routing` bootstrap injects its exact resolved path into the tool mapping block. Pass the target repository via `--root <target-project-root>`. If global `python` is unavailable on `PATH`, call `load_workspace_dependencies` to obtain the host's bundled Python executable path.
