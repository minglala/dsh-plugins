# Behavior-Preserving Refactoring

Use when the requested outcome is a structural cleanup, move, split, rename,
extraction, or internal redesign that must preserve existing observable
behavior. If behavior is intentionally changing, use the normal bug/feature
workflow instead and state the intended change explicitly.

This reference owns the behavior-preservation method, not design approval,
planning, task completion, or retirement authority.

## Before Editing

1. **Define the preserved surface.** Name the public exports/signatures, accepted
   inputs and outputs, error behavior, side effects, initialization/execution
   order, persistence shape, and compatibility obligations that callers can
   observe. Do not claim preservation for an unknown surface.
2. **Capture a baseline.** Read the current owners and dependency direction.
   Run the smallest existing tests/checks that cover the surface before editing;
   record their exact result. If coverage is missing, add characterization or
   differential checks first when feasible. Without a baseline, state the
   evidence gap instead of promising unchanged behavior.
3. **Choose the minimum transformation.** Prefer move/extract in place over
   redesign. Keep unrelated formatting, dependency upgrades, bug fixes, and
   "while I am here" changes out of the slice.

## During Editing

- Make small, coherent moves. After each meaningful step, rerun the relevant
  baseline checks and inspect imports/exports for cycles and ordering changes.
- Preserve the authorized compatibility boundary. A rename or path change is a
  behavior change for external consumers unless the request authorizes that
  contract change or a compatibility path is deliberately retained.
- If a latent defect appears, record it and stop or split it into a separately
  authorized change; do not silently fix it inside a no-behavior-change claim.
- When an old owner is removed, reuse the existing retirement rule: identify the
  replacement owner and verify no live references remain. Do not leave a
  duplicate fallback merely to avoid updating callers.

## Evidence Before Claiming Completion

Use the same inputs/checks before and after where practical. For an expensive or
stateful surface, use a focused differential check: identical input -> old vs
new behavior -> compare observable results. Tests passing on both versions do
not prove untested behavior is unchanged.

Emit this compact block only for medium/high-risk or weakly tested refactors;
small local moves with complete passing coverage need only the normal receipt:

```text
Behavior Preservation:
- Preserved Surface:
- Baseline Evidence:
- After Evidence / Differential Result:
- Compatibility / Side-Effect Check:
- Intentional Behavior Change: none | <authorized change>
- Uncovered Behavior:
```

If the baseline is missing, checks fail, or a public contract changed outside the
authorized scope, report `needs-verification` or return to the owner workflow;
do not close the refactor as behavior-preserving.
