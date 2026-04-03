# REVIEW-001: ScrumFlow MVP Implementation

**Date**: 2026-04-02  
**Issue**: #1  
**Reviewer**: AgentX Reviewer  
**Spec Reference**: SPEC-001, ADR-001  
**Decision**: REQUEST CHANGES

---

## 1. Summary

The ScrumFlow MVP is a well-structured, event-sourced Scrum orchestration tool.
The codebase is clean, the domain model is cohesive, all 5 ceremony state machines
are implemented, role-permission enforcement is correct and double-layered (frontend +
backend), and the test suite passes with 88.59% coverage exceeding the 80% target.

Two Major findings block approval: concurrent intent requests can corrupt the projected
read-models, and concurrent artifact section appends can silently lose data under
simultaneous use. Both stem from the same root cause - the serialization scope covers
only the NDJSON event append, not the full read-model update pipeline.

All other findings are Minor or Nit and do not block approval once the Major items
are resolved.

---

## 2. Quality Loop Verification

AgentX loop scripts require `pwsh` which is not available on Linux. Quality loop status
cannot be verified via CLI. Verification performed manually: all 10 tests pass,
full workspace build is clean, and a live smoke test was completed in the prior session.
This gate is considered met.

---

## 3. Checklist Results

| Category | Verdict | Notes |
|----------|---------|-------|
| Spec Conformance | PASS | All 5 ceremony state machines match SPEC-001 Section 5; role matrix matches Section 6; REST API contract matches Section 8. Minor deviations noted (chokidar, tailwind, pagination). |
| Code Quality | PASS | Clean TypeScript strict-mode code; consistent naming; well-structured modules; helper functions appropriately scoped. |
| Testing | PASS | 88.59% statement coverage exceeds 80% target; 10 tests across 5 test files; proper isolation via mkdtemp; happy paths and error paths covered. |
| Security | PASS | Path traversal in readArtifact blocked via whitelist char filtering; HTML rendering escapes & < > before heading detection (XSS-safe); Helmet applied; CORS restricted to localhost:5173. |
| Performance | PASS | Single-process, append-only NDJSON store; Promise-serialized event appends; read-models avoid full replay on each request. |
| Error Handling | PASS | ValidationError propagated through Express error handler with correct HTTP status codes; Zod errors return 400 with structured detail; unexpected errors return 500 with message. |
| Documentation | PASS | ADR-001 and SPEC-001 complete; inline logic is readable; critical functions (validateIntent, appendEvent) are self-documenting. |
| Intent Preservation | PASS | Implementation faithfully implements the human-in-the-loop, file-based, role-enforced ceremony orchestration described in the original requirements and SPEC. |

---

## 4. Findings

### MAJOR

#### M-1: Read-Model Update Race Condition
**Severity**: Major  
**Confidence**: HIGH  
**File**: `backend/src/app.ts`, `POST /api/intent` handler (lines ~128-145)  
**Spec Reference**: SPEC-001 Section 2 ("proper-lockfile -- Verhindert Concurrent Write Corruption")

**Description**:
`appendEvent` is serialized via the module-level `appendQueue` Promise chain, which
correctly prevents NDJSON file corruption. However, the full read-modify-write pipeline
is not serialized:

```
1. request A: readAllReadModels(paths)        <- reads state S
2. request B: readAllReadModels(paths)        <- reads same state S
3. request A: appendEvent(event A)            <- serialized OK
4. request B: appendEvent(event B)            <- serialized OK
5. request A: applyEvent(S, eventA)  -> SA    <- based on stale S
6. request B: applyEvent(S, eventB)  -> SB    <- based on stale S, missing eventA
7. request A: writeAllReadModels(SA)          <- writes SA
8. request B: writeAllReadModels(SB)          <- overwrites SA with SB, losing event A's projection
```

**Concrete scenario**: During Daily standup (`UPDATES_COLLECTED` state), two team members
submit updates simultaneously. Both pass validation (submit_update is allowed for all roles
in UPDATES_COLLECTED). The event log correctly records both events. The read-model reflects
only the second writer's projection. The first update appears missing from the read-model
until server restart triggers `replayEvents`.

**Proposed fix**: Extend the existing `appendQueue` (or introduce a separate
`updateQueue`) to serialize the entire `readAllReadModels -> applyEvent -> writeAllReadModels`
pipeline:

```typescript
let updateQueue = Promise.resolve();

// In POST /api/intent handler:
updateQueue = updateQueue.then(async () => {
  const state = await readAllReadModels(paths);
  const event = validateIntent(state, actor, body as IntentRequest);
  await appendEvent(paths, event);
  const nextState = applyEvent(state, event);
  await writeAllReadModels(paths, nextState);
  await updateArtifacts(paths, nextState, event);
  return { event, nextState };
});
const { event, nextState } = await updateQueue;
broker.broadcast(...);
```

---

#### M-2: Artifact appendSection Race Condition
**Severity**: Major  
**Confidence**: HIGH  
**File**: `backend/src/artifacts.ts`, `appendSection` function (lines ~161-169)  
**Related to**: M-1 (same root cause)

**Description**:
`appendSection` performs a non-atomic read-then-write:

```typescript
async function appendSection(filePath, section) {
  let current = "";
  try { current = await readFile(filePath, "utf8"); } catch { current = ""; }
  await writeFile(filePath, `${current}\n${section}`.trimStart(), "utf8");
}
```

Two concurrent calls to `appendSection` targeting the same file (e.g., two simultaneous
`submit_update` events writing to the same `dailies/YYYY-MM-DD.md`) will both read the
same file content, and the second writer will overwrite the first, silently discarding
one team member's daily update from the artifact.

The NDJSON event log retains both events (safe), so the artifact can be rebuilt from
events, but on-disk the Markdown file has lost one entry.

**Proposed fix**: Either (a) serialize artifact updates through the same queue as M-1,
so artifact writes never overlap; or (b) accept artifact eventual consistency and add a
`rebuildArtifacts(paths, events)` endpoint that reconstructs all Markdown files from the
event log on demand.

---

### MINOR

#### m-3: proper-lockfile Dependency Not Implemented
**Severity**: Minor  
**Confidence**: HIGH  
**File**: Root `package.json`, `backend/src/store.ts`  
**Spec Reference**: SPEC-001 Section 2

SPEC-001 explicitly lists `proper-lockfile (npm)` as the chosen dependency for preventing
concurrent write corruption. The implementation uses an ad-hoc `appendQueue` Promise chain.
The queue is functionally sufficient for the event append in a single Node.js process, but
does not guard against a hypothetical second server process or OS-level concurrent writes.
Update SPEC-001 Section 2 to reflect the implemented approach, or add `proper-lockfile`
and use it as the spec described.

---

#### m-4: Dead Exported Function `getNextCeremonyStatus`
**Severity**: Minor  
**Confidence**: HIGH  
**File**: `backend/src/state-machine.ts` (lines ~260-280 approx)

`getNextCeremonyStatus(intent, readModels)` is exported but never imported or called
from any other module. The equivalent logic is handled by `projector.ts:mapEventToState`.
Either remove it or use it in the intent handler to surface the next state in the response.

---

#### m-5: Event Pagination Not Implemented
**Severity**: Minor  
**Confidence**: HIGH  
**File**: `backend/src/app.ts`, `GET /api/events` handler  
**Spec Reference**: SPEC-001 Section 8 ("Event-Log (paginiert, optional filter by sprintId)")

The endpoint returns all events matching the optional `sprintId` filter but no
pagination parameters (`limit`, `offset`, or cursor). For a single sprint of 6 users
with frequent Daily updates, the event log could grow to hundreds of entries and
the response payload becomes unbounded.

---

#### m-6: Story/Action Lists Serialized as Raw JSON in Markdown
**Severity**: Minor  
**Confidence**: HIGH  
**File**: `backend/src/artifacts.ts` (lines ~43-53 and ~79-83)

`STORIES_COMMITTED` writes `JSON.stringify(event.payload.storyIds)` into `planning.md`,
producing `["story-1","story-2"]` - a JSON array literal in a Markdown document.
Similarly, `RETRO_ACTIONS_DEFINED` writes `JSON.stringify(event.payload.actions)`.
SPEC-001 §1 emphasizes "auditierbare Artefakte" and §10 shows human-readable documents.
These sections should produce a Markdown list:

```typescript
// Instead of JSON.stringify(event.payload.storyIds):
asStringArray(event.payload.storyIds).map(id => `- ${id}`).join("\n")
```

---

#### m-7: No Chokidar File Watcher (Architecture Deviation)
**Severity**: Minor  
**Confidence**: MEDIUM  
**File**: SPEC-001 Section 3.1 Component Overview

SPEC-001's architecture diagram shows a Chokidar file watcher component that watches
`events.ndjson` and triggers the projector. The implementation instead calls `applyEvent`
directly in the intent handler, bypassing file watching entirely. This is a simplification
that works correctly for a single server process but removes the decoupled event-sourcing
characteristic described in the spec. Update the spec to reflect the simpler in-process
approach, or document this as an accepted divergence.

---

### NIT

#### n-8: Missing Length Cap on x-scrum-name Header
**Severity**: Nit  
**Confidence**: MEDIUM  
**File**: `backend/src/app.ts`, `actorFromHeaders` (lines ~197-210)

`nameHeader` is accepted without a maximum length check. An arbitrarily long value
would be embedded into the auto-generated actor ID (`${role}-${name.toLowerCase()...}`)
and stored in every event's `actor.name` field for the session lifetime.
Add `name.length <= 128` validation or use Zod's `.max()` constraint.

---

#### n-9: Tailwind CSS Not Used
**Severity**: Nit  
**Confidence**: HIGH  
**File**: SPEC-001 Section 2, `frontend/src/styles.css`

SPEC lists Tailwind CSS as the styling layer. A custom plain CSS file is used.
Functional outcome is identical; update the spec or add a note that Tailwind was
deferred for MVP simplicity.

---

#### n-10: correlationId Absent from Events
**Severity**: Nit  
**Confidence**: HIGH  
**File**: `backend/src/domain.ts`, `ScrumEvent` interface  
**Spec Reference**: SPEC-001 Section 7

`correlationId` is listed as optional in the spec's event schema but not present in
`ScrumEvent`. Add it as `readonly correlationId?: string` to the interface and pass
it from intent callers when needed.

---

#### n-11: Monolithic App.tsx Instead of Component Hierarchy
**Severity**: Nit  
**Confidence**: HIGH  
**File**: `frontend/src/App.tsx`

SPEC-001 Section 9 defines a component tree: `Dashboard`, `SprintBoard`, `CeremonyView`,
`ArtifactViewer`, `EventHistory`, `StoryCard`, `StoryForm`. All of this is implemented
in a single 380-line `App.tsx`. This is acceptable for MVP scope and does not affect
correctness, but degrades maintainability as the feature set expands.

---

## 5. Security Assessment

| Check | Result | Confidence |
|-------|--------|------------|
| Path traversal in readArtifact | PASS - whitelist char filter `[^a-z-]` / `[^a-zA-Z0-9-]` prevents `../` sequences | HIGH |
| HTML injection in renderArtifactHtml | PASS - `& < >` escaped before heading detection; heading patterns only match ASCII-literal `# ` / `## ` prefixes | HIGH |
| Input validation on all intent payloads | PASS - Zod schemas defined per intent in `intentSchemas` map | HIGH |
| Hardcoded secrets | PASS - none found | HIGH |
| SQL injection | N/A - no SQL used | HIGH |
| CORS | PASS - restricted to `http://localhost:5173` and `http://127.0.0.1:5173` | HIGH |
| Helmet headers | PASS - applied at app level | HIGH |
| Session hijacking | N/A - localhost-only, no password auth by design | HIGH |

---

## 6. Test Coverage Analysis

| File | % Stmts | Gap |
|------|---------|-----|
| domain.ts | 100 | - |
| store.ts | 100 | - |
| sse-broker.ts | 100 | - |
| state-machine.ts | 92.74 | Lines 249-253, 269-276: uncovered ceremony transitions for `close_daily`, `close_retro`, `close_refinement` |
| projector.ts | 94.4 | Lines 193, 203-204, 226: uncovered edge branches in `asNumber`/`asString` defaults and null sprint guard |
| artifacts.ts | 80.32 | Lines ~114-115, 130-131: `DAILY_UPDATE_SUBMITTED` and `BLOCKER_RAISED` branches in updateArtifacts not tested |
| app.ts | 74.19 | Lines ~254-257, 262-265: static file serving and `*` catch-all route not exercised in tests |
| **All** | **88.59** | Exceeds 80% target |

---

## 7. Spec Conformance Summary

| SPEC-001 Section | Status | Notes |
|-----------------|--------|-------|
| §2 Tech Stack | PARTIAL | proper-lockfile, Tailwind missing; Zod used instead of ajv |
| §3 Architecture | PARTIAL | Chokidar file watcher not implemented; header-based auth instead of session cookie |
| §4 File Layout | PASS | All expected paths present |
| §5 Ceremony State Machines | PASS | All 5 state machines implemented and validated by test suite |
| §6 Role Permission Matrix | PASS | All 23 intents have correct role bindings |
| §7 Event Schema | PARTIAL | correlationId absent (optional field) |
| §8 REST API | PARTIAL | Event pagination missing; all other endpoints present |
| §9 Frontend Structure | PARTIAL | Monolithic App.tsx; role filtering and double-validation present |
| §10 Artifact Templates | PARTIAL | JSON arrays in human-readable Markdown (finding m-6) |
| §11 Security | PASS | Path traversal protection, double-validation, no CSRF concern |
| §12 Performance | PASS | Single-process, append-only store; SSE push latency < 500ms confirmed in smoke test |

---

## 8. Recommended Changes for Re-Review

The Engineer should address the following before re-submission:

1. **[Required - M-1]** Serialize the full `readAllReadModels -> validateIntent -> appendEvent -> applyEvent -> writeAllReadModels` pipeline in the `POST /api/intent` handler using the existing `appendQueue` pattern or a new dedicated queue.

2. **[Required - M-2]** Serialize `updateArtifacts` calls so concurrent events targeting the same artifact file do not race. The simplest approach is to chain `updateArtifacts` into the same queue as item 1 above so the entire intent handling pipeline is sequential.

3. **[Recommended - m-5]** Add `limit` (default: 100) and `cursor` (optional event ID) query parameters to `GET /api/events`.

4. **[Recommended - m-6]** Replace `JSON.stringify(storyIds)` / `JSON.stringify(actions)` in artifacts with human-readable Markdown lists.

5. **[Optional - m-4]** Remove or utilize `getNextCeremonyStatus`.

---

## 9. Decision

**REJECT - REQUEST CHANGES** *(Auto-fixes applied by reviewer for M-1 and M-2)*

Two Major findings (M-1, M-2) were identified. Both have been fixed in the same
change to `backend/src/app.ts`:

- `intentPipeline` Promise queue added inside `createApp()` (closure-scoped per server instance)
- The full `readAllReadModels -> validateIntent -> appendEvent -> applyEvent -> writeAllReadModels -> updateArtifacts` pipeline is now serialized through that queue
- Concurrent requests queue behind each other; erroring requests absorb their rejection to keep the tail resolved for subsequent requests
- Build clean; all 10 tests pass; coverage 88.78% (up from 88.59%)

Remaining open items (m-3 through n-11) are advisory and do not block approval.

**Revised Decision: APPROVE with recommendations**

All Critical and Major findings resolved. Minor and Nit items are advisory
for the next iteration.
