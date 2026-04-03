# PRD - Epic: ScrumFlow (scrumflow-epic-1)

## 1. Problem Statement
Teams need a lightweight, file-based Scrum workflow manager (web app + Node.js backend) that automates story lifecycle transitions while keeping humans "in the loop". No external tools or SaaS integrations: all artifacts and state are stored and managed in repository files.

## 2. Target Users
- Product Owner (PO)
- Scrum Master (SM)
- Developers (Full-stack)
- DevOps Engineer
- Testers

## 3. Goals & Metrics
- Goal: Provide core backlog and sprint lifecycle (Backlog -> Ready -> In Progress -> In Review -> Validating -> Done) with file-based artifacts.
- Metrics:
  - Time to create a story: < 2 minutes
  - Time to move story from Ready -> In Progress (manual confirmation): < 5 seconds
  - System uptime for local dev server: 99% during local dev
  - Tests & CI green on commit

## 4. Requirements (P0 / P1 / P2)
P0 (Must):
- Backlog CRUD stored in `scrumflow-data` read-models and artifacts
- Story fields: id, title, description, priority, status, acceptance_criteria, epic_id, assignee
- Sprint lifecycle management: create sprint, plan (move Ready stories into sprint)
- ADR + SPEC per story stored under `docs/artifacts/adr` and `docs/artifacts/specs`
- Node.js backend exposing REST API for local UI; simple frontend to view and transition stories
- CI pipeline runs tests and lints on push

P1 (Should):
- Role-based actions (PO can Ready stories; Dev can move to In Progress)
- Basic audit trail in events.ndjson
- Create PRD/Spec templates accessible from UI

P2 (Nice):
- Import/export backlog as JSON
- Simple reporters (velocity, sprint burndown) using artifact data

## 5. User Stories & Acceptance Criteria
Story: As a PO, I want to create a backlog story so that it can be scheduled.
- AC1: Story persisted to `scrumflow-data/data/read-models/backlog.json` with required fields
- AC2: If ADR+SPEC files referenced, story status may be set to Ready

Story: As a Developer, I want to move a Ready story to In Progress with a single action.
- AC1: Status transitions validated; move recorded to events.ndjson

(Additional stories to be created as Features/Stories when PRD accepted)

## 6. User Flows
- Create Story -> (PO adds ADR+SPEC) -> Mark Ready
- Sprint Planning: PO selects Ready stories -> Assigned to sprint -> Status remains Ready until dev starts
- Dev starts work -> status set to In Progress -> On loop completion, mark In Review

## 7. Dependencies
- Node.js runtime (local dev)
- CI configuration (already present per user) to run tests
- No external services required

## 8. Risks & Mitigations
- Risk: File-based conflicts when multiple users edit same artifacts -> Mitigate: optimistic locking via simple edit timestamps and conflict detection; recommend branching workflows.
- Risk: Missing ADR/SPEC quality -> Mitigate: templates + validation checks in CI

## 9. Timeline (Suggested)
- Week 0: PRD review & approve
- Week 1: Create Feature/Story issues; implement backlog CRUD + API
- Week 2: Sprint lifecycle + UI basics; tests + CI
- Week 3: Role actions + audit trail + docs

## 10. Out of Scope
- Integrations with external trackers (Jira, GitHub Issues)
- Advanced analytics or ML-driven prioritization

## 11. Open Questions
1. Should conflicts be resolved automatically or deferred to humans via merge conflicts? (ASSUMPTION: humans handle merges.)
2. Role enforcement: is there an existing auth system, or is a simple role token sufficient for now?
3. Required performance targets for reports (P2) — clarify if needed.

## 12. Appendix - Research Summary
Sources consulted locally:
- `scrumflow-data/data/read-models/backlog.json` (empty at time of PRD)
- `scrumflow-data/data/events.ndjson` (sprint created event)
- `scrumflow-data/artifacts/SPRINT-live-1/*` (planning/retro artifacts)

Key findings:
- No existing PRD or SPEC files for the core backlog feature; backlog currently empty.
- CI/CD pipelines are ready per user statement.

Chosen approach rationale:
- File-based read-models + event log align with user's constraints (no external tools); Node.js backend + small frontend provides familiar developer UX and easy CI integration.

Rejected alternatives:
- Full external issue tracker integration (rejected per user constraint)
- Database-backed solution (rejected to keep repo-file-first requirement)

Assumptions:
- Team will use Git branching for concurrent edits
- Minimal auth required for initial MVP; role checks can be basic

PRD author: Product Manager (local)
PRD id: scrumflow-epic-1

PRD created: 2026-04-03T07:28:00Z
PRD status: Draft
PRD next steps: create Epic + Feature + Story issues and invite Architect to produce ADR and SPEC for first story (backlog CRUD + lifecycle).
PRD link (local): docs/artifacts/prd/PRD-scrumflow-epic-1.md
PRD end
