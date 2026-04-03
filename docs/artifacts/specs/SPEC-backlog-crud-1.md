# Tech Spec - Backlog CRUD & Story Lifecycle (SPEC-backlog-crud-1)

## Overview
This Tech Spec implements the PRD backlog CRUD and sprint lifecycle features using the chosen architecture: Read-model JSON + append-only event log. The spec defines API contracts, data models, event schemas, storage rules, and operational constraints. No implementation code is included.

## Selected Tech Stack
- Runtime: Node.js 20.x (LTS)
- Web framework: Fastify 4.x or equivalent (minimalist, schema-driven routing)
- Schema validation: JSON Schema + AJV for request/response validation
- Testing: Jest 29.x (unit), Playwright for light E2E (optional)
- Storage: Repository files under `scrumflow-data/` (read-models, artifacts, events.ndjson)
- CI: existing pipelines (validate schema, run tests, run read-model integrity checks)

Confidence: MEDIUM

## API Contracts

### List Stories
| Endpoint | Method | Request | Response |
|---|---|---|---|
| /api/stories | GET | query: status?, priority?, sprintId? | 200: { stories: [ Story ] }

### Create Story
| Endpoint | Method | Request | Response |
|---|---|---|---|
| /api/stories | POST | Body: CreateStory | 201: { id }

CreateStory schema:
| Field | Type | Required | Notes |
| id | string | optional | If omitted, server generates a stable id |
| title | string | required | max 256 chars |
| description | string | optional | markdown allowed |
| priority | integer | optional | lower is higher priority, default 50 |
| status | enum | optional | enum: Backlog, Ready, In Progress, In Review, Validating, Done |
| acceptance_criteria | array[string] | optional | list of ACs |
| epic_id | string | optional | foreign reference to epic |
| assignee | string | optional | user id or email |

### Get Story
| Endpoint | Method | Request | Response |
| /api/stories/{id} | GET | path: id | 200: Story | 

### Update Story (partial)
| Endpoint | Method | Request | Response |
| /api/stories/{id} | PATCH | Body: PartialStory | 200: Story |

PartialStory: any mutable subset of CreateStory fields; status transitions must validate allowed transitions.

### Transition Status
| Endpoint | Method | Request | Response |
| /api/stories/{id}/transition | POST | Body: { to: Status, comment?: string } | 200: Story

Server must validate transitions: allowed transitions are defined in PRD (Backlog -> Ready -> In Progress -> In Review -> Validating -> Done) and reject invalid hops unless forced by elevated role.

## Data Model

Story (read-model) fields:
| Field | Type | Nullable | Validation |
| id | string | no | UUID-like or slug |
| title | string | no | 1-256 chars |
| description | string | yes | markdown allowed |
| priority | integer | no | 0..100 |
| status | enum | no | one of defined statuses |
| acceptance_criteria | array[string] | yes | each <= 500 chars |
| epic_id | string | yes | reference to epic |
| assignee | string | yes | user id/email |
| created_at | string (ISO8601) | no | timestamp |
| updated_at | string (ISO8601) | no | timestamp |
| spec_path | string | yes | path to SPEC file if present |
| adr_path | string | yes | path to ADR file if present |

Event schema (events.ndjson) - one JSON object per line
| Field | Type | Notes |
| id | string | event id |
| type | string | e.g., STORY_CREATED, STORY_UPDATED, STATUS_CHANGED |
| timestamp | ISO8601 | event time |
| actor | object | { id, role, name } |
| payload | object | event-specific payload |

Example event types and payload shapes are documented in Appendix A.

## Storage Rules & Atomicity
- All writes to read-model must be atomic: write to temp file and rename (move) into place.
- Events must be appended line-by-line with fsync to minimize loss on crash.
- Provide a `rebuild` tool to rebuild read-model from events.ndjson (deterministic replay).
- On startup, API may validate read-model integrity and optionally rebuild from events if corruption detected.

## Concurrency & Conflict Handling
- On write, include `expectedUpdatedAt` or `version` header; if mismatch, fail with 409 Conflict and return current object.
- For automated workflows (CI), provide a non-authoritative `force` flag requiring elevated role.

## Security
- Minimal auth model for MVP: role token passed in Authorization header (Bearer). Roles: PO, SM, DEV, TESTER, ADMIN.
- Input validation for all endpoints via JSON Schema. Reject unknown properties.
- No secrets committed; environment config via env vars.

## Operational Concerns
- CI must run schema checks on all modified read-models and event log entries in push.
- Provide linter for read-models to avoid accidental format changes.

## Sequence Diagrams

### Create Story Flow
```mermaid
sequenceDiagram
  participant UI
  participant API
  participant EVENTS as events.ndjson
  participant READ as backlog.json

  UI->>API: POST /api/stories {CreateStory}
  API->>EVENTS: append STORY_CREATED
  API->>READ: update read-model (atomic write)
  API-->>UI: 201 {id}
```

### Status Transition Flow
```mermaid
sequenceDiagram
  UI->>API: POST /api/stories/{id}/transition {to: In Progress}
  API->>EVENTS: append STATUS_CHANGED
  API->>READ: update read-model
  API-->>UI: 200 {Story}
```

## Test Plan
- Unit tests for validators + service logic (mock FS), coverage target >=80%
- Integration tests for API endpoints using temporary repo fixtures
- CI check: schema validation for read-model and event append correctness

## Migration & Backwards Compatibility
- Provide `rebuild` tool so future storage changes can backfill read-model from events
- Maintain event schema version field; migrations handled by replay logic with migration steps

## AI/GenAI Assessment (Architect)
- PRD does not require AI features. AI-first assessment: GenAI not necessary for backlog CRUD or lifecycle management. No AI/LLM integration planned for MVP.

## PM Fit Validation
- This Tech Spec implements the PRD requirements for backlog CRUD, status lifecycle, ADR/SPEC references, and CI validation.

## Appendix A - Event Types
| Type | Payload |
| STORY_CREATED | { story: Story } |
| STORY_UPDATED | { id, changes } |
| STATUS_CHANGED | { id, from, to, comment } |

SPEC author: Solution Architect (AgentX Auto)
SPEC id: SPEC-backlog-crud-1
SPEC created: 2026-04-03T07:30:00Z
SPEC status: Draft
SPEC end
