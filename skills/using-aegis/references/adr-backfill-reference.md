# Aegis ADR Gate & Auto Backfill Reference

Use this portable reference in `recording-architecture-decisions` and `verification-before-completion` (`expanded-closeout.md`) to filter architecture decisions and keep current-state baselines synchronized.

## ADR Creation Gate

Create or update an ADR only when the executed decision satisfies all applicable gate criteria:

1. **Hard to reverse**: Changing it later requires breaking contracts, migrating persisted state, or reworking multiple owners.
2. **Surprising without context**: Future readers of the code or diff would reasonably wonder why this choice was made over alternatives.
3. **Real trade-off**: Competing constraints were weighed against concrete alternatives (not routine wiring, formatting, or single-owner bug fixes).

If the gate fails, record `ADR Action: skip` and keep only a lighter checkpoint or commit note if needed.

## Retro / Memory Filter

Classify each candidate before touching ADR storage:

- **`executed durable decision`**: Implemented and verified architectural choice — eligible for ADR creation, amendment, or supersession.
- **`unexecuted idea`**: Design option or unimplemented plan — keep out of accepted architecture memory (`skip`).
- **`process note`**: Task coordination, debugging log, or temporary rollout sequence — keep in work records or commit history, not ADRs (`lighter record` / `skip`).

## ADR Backfill Check

For completed medium/high architecture, contract, ownership, persistence, compatibility, or retirement work:

1. Inspect the executed work record (`docs/aegis/work/...` when present) and final diff/commits rather than unexecuted plans.
2. Check whether the target project owns its own ADR directory (e.g., `docs/adr/`) or uses `docs/aegis/adr/`. Never duplicate the same decision into both.
3. Check if an existing ADR already governs the affected surface:
   - If yes and still valid -> `skip` (cite the existing ADR).
   - If yes and needs refinement -> `amend`.
   - If replaced by a new architectural direction -> `supersede`.
   - If net-new and passes the ADR Creation Gate -> `create`.
4. **Baseline Sync Closure**: Whenever `create`, `amend`, or `supersede` runs, verify whether the project's current-state architecture baseline/README/contract docs also changed. Either update the affected baseline or explicitly explain why the existing baseline remains valid.
