Title: Story: Implement Backlog CRUD & Story Lifecycle (story-backlog-crud-1)
Labels: type:story, priority:p0, epic:scrumflow-epic-1

As a Product Owner I want backlog CRUD and a clear story lifecycle so the team can manage work in a file-first manner.

Acceptance Criteria:
- Story persisted to scrumflow-data/data/read-models/backlog.json with required fields (id,title,description,priority,status,acceptance_criteria,epic_id,assignee,created_at,updated_at)
- Spec and ADR references present: docs/artifacts/specs/SPEC-backlog-crud-1.md and docs/artifacts/adr/ADR-backlog-crud-1.md
- Status allowed transitions enforced and recorded to scrumflow-data/data/events.ndjson
- CI validates schema changes on push

Notes:
SPEC: docs/artifacts/specs/SPEC-backlog-crud-1.md
ADR: docs/artifacts/adr/ADR-backlog-crud-1.md
