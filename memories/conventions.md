# Starter Conventions

- Keep fixes focused on the root cause instead of layering surface patches.
- Preserve existing style and public APIs unless the task requires a deliberate change.
- Validate the edited surface directly after changes with the smallest reliable check.
- Add new memory entries only after the pattern or lesson has been verified in the codebase.
- ScrumFlow runtime data lives in `scrumflow-data/` at the workspace root and is gitignored.
- Backend tests run from the root via `npm test`; full compile validation runs via `npm run build` across both workspaces.
- The frontend uses a single JSON intent console rather than many bespoke forms for ceremony actions in the MVP.
- GitHub Actions workflows in this repo should pin core actions to full commit SHAs and validate the npm workspace from the repository root.