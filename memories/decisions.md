# Starter Decisions

- Record only decisions that materially affect future implementation or maintenance.
- Include the date, the decision, and a brief rationale in each new entry.
- Prefer updating an existing decision entry when replacing prior guidance instead of duplicating it.
- 2026-04-02: Implemented ScrumFlow as a root npm workspace with separate `backend` and `frontend` packages to keep the file-backed Node API isolated from the React UI.
- 2026-04-02: Used an append-only NDJSON event log plus projected JSON read-model files under `scrumflow-data/` for the initial ScrumFlow MVP because this preserves auditability and simple local inspection.
- 2026-04-02: CI/CD readiness for the MVP is implemented as GitHub Actions CI plus a release packaging workflow, while true automated deployment remains deferred until a concrete hosting target exists.