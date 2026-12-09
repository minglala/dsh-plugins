# External Action Gate

Use before the first action whose effects cross the local task boundary or are
hard to reverse. This is a short decision aid, not a host approval replacement
and not a new final-report owner.

## Trigger

Apply when the authorized work includes any of:

- remote or shared-state mutation: `push`, PR/merge/tag, publish, deploy, release,
  remote deletion, or modifying shared/production data or configuration;
- bulk, recursive, wildcard, or otherwise broad deletion, especially untracked
  files or paths not individually enumerated;
- credential/permission changes or actions that can expose secrets;
- installing or executing third-party code whose install scripts or runtime can
  access the network, credentials, or system state.

Do not apply to read-only inspection, local reversible edits, ordinary task-local
commits within an already authorized scope, or repetition of the same unchanged
action after its gate passed. A requested action is not automatically an
irreversible one; classify the concrete operation.

## Four Checks

1. **Authority**: Does the current user instruction authorize this exact action,
   target, environment, and scope? A previous approval covers an unchanged
   action only. Broad assent after a scope change is not authorization. Host
   approval prompts remain authoritative where present.
2. **Impact**: Identify the concrete branch/remote/path/environment, affected
   consumers and data, secret exposure risk, and whether unrelated or
   user-preexisting state could be touched. Resolve repository facts with
   read-only inspection, not a user question.
3. **Reversibility**: Prefer a reversible path. Record an available backup,
   revert commit, retained artifact, or rollback command and whether it was
   verified. If the target is persistent state or data, reuse the existing
   `Data Destruction Guard` rather than creating a second card.
4. **Readiness**: Require fresh, action-relevant evidence before remote release,
   merge, deploy, or destructive mutation. Verification does not itself grant
   authority; authorization does not itself prove readiness.

Emit this card when the action is remote/shared-state or broad deletion and any
check needs a judgment beyond restating known facts; also emit it for secret
exposure or third-party execution whenever its scope is not already concrete,
explicitly authorized, and covered by project rules. Do not emit it for routine
local work or a repeated unchanged action. If all checks are explicit and
routine, keep only the normal execution evidence.

```text
External Action Gate:
- Action / Target / Environment:
- Authorized Scope:
- Blast Radius / Sensitive Data:
- Reversible / Rollback:
- Evidence:
- Decision: proceed | narrow | ask | stop
```

- `proceed`: all checks are satisfied, including explicit authorization for the
  concrete external/irreversible action; execute only that scope and read back
  the result.
- `narrow`: a smaller reversible subset satisfies the request; state the narrower
  action and proceed only within existing authority.
- `ask`: authority, target, environment, or destructive scope is unresolved;
  ask one concrete question with the smallest safe options. Read-only inspection
  may continue.
- `stop`: evidence fails, secrets would be exposed, or the action exceeds the
  authorized scope; preserve state and report the blocker.

For a requested `push` plus cleanup, use separate gates when the targets differ
(e.g. remote branch vs local paths) or when cleanup can destroy data. If cleanup
only removes named, regenerable build outputs within an already authorized
scope, one combined gate may cover both. Enumerate deletion candidates first;
never substitute a broad `clean -fd`, wildcard, or recursive deletion for the
confirmed list. Prefer moving uncertain files to a retained backup over deleting
them.

For secrets, never echo credential values into the receipt, logs, commit, or
question. Name the secret's location/owner and the affected exposure path only.

For the existing Data Destruction Guard, treat persistent user data,
source-of-truth records, credentials, unique uncommitted work, and irreproducible
artifacts as data even when they are also files. Named regenerable build outputs
are not data. Uncertain classification uses the more protective path.
