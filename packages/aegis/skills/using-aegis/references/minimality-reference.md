# Aegis Minimality & Existence Reference

Use this portable reference whenever planning, design, or debugging proposes a new owner, skill, artifact, host adapter, fallback, compatibility branch, workflow step, repair surface, or benchmark metric.

## Existence Check

Do not add a new surface merely to patch around a broken canonical owner or silence a symptom. Prove that no existing owner can absorb the responsibility cleanly first:

```text
Existence Check:
- Proposed new surface:
- Existing owner / reuse candidate:
- Why existing surface is insufficient:
- Creation proof:
- Entropy / retirement impact:
- Decision: reuse-existing | add-with-proof | defer | reject | needs-first-principles-review
```

Rules:

- `reuse-existing`: route the change into the existing canonical owner; do not create the proposed surface.
- `add-with-proof`: proceed only after recording why existing surfaces cannot own it, what verification signal proves the new surface works, and whether an older surface retires.
- `defer` / `reject`: hold or drop the new surface rather than creating a second owner.
- `needs-first-principles-review`: invoke `first-principles-review` before committing to the design or plan.

## Minimality Check

Use before adding a new branch, fallback, adapter, compatibility path, or repair surface during debugging or implementation:

```text
Minimality Check:
- Existing owner / reuse path:
- Correct owner and bug class:
- New path and existence proof:
- Invalid responsibility retired or scheduled:
- Legitimate capability on the same carrier retained, if any:
- Verdict: sufficient repair | local patch | needs first-principles review
```

Rules:

- A minimal fix is the smallest sufficient repair at the canonical owner of the bug class, not the smallest textual diff at a downstream symptom site.
- A `local patch` is non-final unless it records both a concrete retention reason and an explicit retirement trigger.
- Any retained fallback, adapter, or compatibility path requires a retirement trigger or scheduled removal condition before completion (`verification-before-completion`).
- If retirement touches old code, external compatibility, or persistent state, compose `anti-entropy-governance`.
