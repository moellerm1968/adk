# Deployment Readiness

## Scope

ScrumFlow is currently implemented as a local Node.js application with a React frontend.
This repository is now CI-ready and package-ready, but it is not fully CD-ready because
no target hosting environment, runtime secret store, or environment approval model has
been defined yet.

## Current Delivery Status

| Area | Status | Notes |
|------|--------|-------|
| Continuous integration | Ready | `.github/workflows/ci.yml` builds both workspaces and runs backend tests. |
| Release packaging | Ready | `.github/workflows/release-package.yml` produces a tagged or manually triggered deploy bundle. |
| Automated deployment | Not configured | No server, container registry, VM, or platform target is defined in the repo. |
| Runtime health check | Ready | Backend exposes `GET /api/health` and returns `{ "ok": true }`. |
| Secrets management | Ready for current scope | No runtime secrets are required for the local MVP. |

## Workflow Overview

### CI

Trigger sources:
- push to `main`
- push to `master`
- pull requests
- manual dispatch

Validation steps:
- `npm ci`
- `npm run build`
- `npm test`

Outputs:
- Uploaded `backend/dist/`
- Uploaded `frontend/dist/`

### Release Package

Trigger sources:
- git tags matching `v*`
- manual dispatch

Bundle contents:
- `backend/dist/`
- `backend/package.json`
- `frontend/dist/`
- `frontend/package.json`
- root `package.json`
- root `package-lock.json`
- `config/scrum.json`

Output:
- `scrumflow-deploy-<ref>.tar.gz`

## Local Deployment Procedure

1. Extract the deployment bundle.
2. Run `npm ci` at the extracted repository root.
3. Start the backend with `node backend/dist/server.js`.
4. Serve `frontend/dist/` from a static file host, or rely on the backend static serving when the frontend bundle is present in the workspace layout.

## Runtime Configuration

Supported environment variables:
- `PORT`: backend listen port. Default is `3000`.
- `SCRUMFLOW_WORKSPACE_ROOT`: optional override for the workspace root used by the backend.

Required repository files at runtime:
- `config/scrum.json`
- writable `scrumflow-data/` directory

## Health Checks

Application health endpoint:
- `GET /api/health`

Expected success response:

```json
{
  "ok": true
}
```

Recommended smoke checks after deployment:
- `GET /api/health` returns `200`
- `GET /api/state/team` returns `200`
- `POST /api/session` returns `200`
- frontend loads and can retrieve state from the backend API

## Rollback

Rollback for a failed release is package-based:

1. Stop the running backend process.
2. Re-deploy the previous successful `scrumflow-deploy-<ref>.tar.gz` bundle.
3. Restart the backend.
4. Verify `GET /api/health` and one state endpoint.

Note: runtime data is stored in `scrumflow-data/`. If application binaries are rolled back,
preserve the current data directory unless the release specifically included a data migration.

## Monitoring And Alerts

Minimum recommended checks for the current MVP:
- Health endpoint success rate stays at `100%`
- Intent response p95 stays below `200ms`
- SSE reconnect rate stays low during normal local usage
- Disk remains writable for `scrumflow-data/`

## Remaining Deployment Gaps

The following items still block full automated CD:
- No target environment definition exists
- No environment-scoped approvals are configured
- No infrastructure provisioning code exists
- No deployment credentials or secret rotation policy is needed yet because no remote target exists

When a target platform is chosen, add a third workflow for environment deployment and gate it
behind the CI workflow plus environment approval rules.