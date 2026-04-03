# ADR - Backlog CRUD & Story Lifecycle (ADR-backlog-crud-1)

## Context
PRD: docs/artifacts/prd/PRD-scrumflow-epic-1.md

Teams require a file-based Scrum workflow manager with a Node.js backend and repository-stored artifacts. Key constraints: no external trackers or SaaS, all state in repository files, human-in-the-loop transitions, and CI validation on commits.

Quality attributes: simplicity, auditability, low operational overhead, merge-friendly, testable via CI.

## Options Considered

### Option 1 (Chosen): Read-model JSON + Append-only event log

- Maintain a canonical read-model file (scrumflow-data/data/read-models/backlog.json) and an append-only events.ndjson log for audit and eventual replay.

Mermaid diagram:
```mermaid
flowchart LR
  UI[Frontend UI]
  API[Node.js API]
  FS[Repository File Storage]
  EVENT[events.ndjson]
  READ[read-model: backlog.json]

  UI -->|REST| API
  API -->|write event entry| EVENT
  API -->|update read-model| READ
  EVENT -->|replay| READ
  API -->|read| READ
  subgraph CI
    LINT[Lint/Test] -->|validate| API
  end
```

Pros:
- Simple JSON model easy to implement and review
- Append-only event log provides auditability and replayability
- Fits file-based constraint exactly
- Easy to validate in CI (schema checks)

Cons:
- Potential merge conflicts on a single read-model file under heavy concurrent edits
- Read-model updates must be atomic (write-temp + rename) to avoid partial writes

Confidence: HIGH

### Option 2: Per-story files (directory-per-story)

- Store each story as a separate JSON/MD file under `scrumflow-data/stories/<id>.json` and use file metadata for indexing.

Mermaid diagram:
```mermaid
flowchart LR
  UI --> API
  API --> FS[stories/<id>.json]
  API --> EVENT
```

Pros:
- Git merge conflicts are confined to individual stories
- Easier to review individual story changes in commits

Cons:
- File system list performance as story count grows
- Harder to compute aggregate views (requires scanning files)

Confidence: MEDIUM

### Option 3: Local embedded DB (sqlite) with file export/import

- Use an embedded DB for runtime and persist snapshots/export to repository files for long-term storage.

Pros:
- Stronger concurrency control and better query performance

Cons:
- Violates strict "file-first" posture for canonical runtime state
- Harder to reason about in PR-based workflows; snapshot synchronization needed

Confidence: LOW-MEDIUM

## Evaluation Matrix

| Criteria | Option 1 (Read-model+Events) | Option 2 (Per-story files) | Option 3 (Embedded DB)
|---|---:|---:|---:|
| Simplicity | High | Medium | Low |
| Merge friendliness | Medium | High | Low |
| Auditability | High | Medium | Medium |
| Query performance | Medium | Low | High |
| Implementation effort | Low | Medium | High |
| CI validation | High | Medium | Low |

## Decision
Choose Option 1: Read-model JSON + append-only events.ndjson.

Rationale: aligns best with PRD constraints (file-first, auditability, CI validation), minimal implementation complexity to reach MVP, and straightforward to implement in Node.js. Per-story files are a viable future migration to improve merge isolation if required.

## Consequences
- Implement atomic file writes and schema validation to reduce partial-write and conflict risks.
- Add a lightweight conflict detection strategy: include lastModified timestamp and write-time compare-or-fail workflow; when conflicts detected, surface to user and leave resolution to normal git merge.
- Provide a tool to rebuild read-model from events (replay) to recover from corruption.

## Implementation Notes (non-prescriptive)
- Read-model schema and event schema must be documented in the Tech Spec.
- The API should write event entries first, then update read-model; idempotency and retries must be safe.

ADR author: Solution Architect (AgentX Auto)
ADR id: ADR-backlog-crud-1

ADR created: 2026-04-03T07:30:00Z
ADR status: Proposed
ADR end
