# Mobile release verification

This release verifies the mobile application changes already present on `main`
through `0bcedfd`: country hotel carousels, seven functioning hotel filters,
real amenities and board-basis metadata, and accessible filter dialogs.

The release workflow runs frontend lint, TypeScript, tests and a production
build, plus backend lint, formatting, tests and PostgreSQL migration validation.
No deployment credentials or production data are required by the workflow.

Before production activation, apply only the reviewed mobile application diff
and hotel-summary metadata fields onto the current production source. Preserve
all unrelated desktop edits and configuration. Verify the mobile country hotel
flow in Chromium and WebKit and ensure the desktop still uses its existing
catalogue and data upstream. Keep the prior images and configuration available
for rollback, and verify frontend and backend health after activation.

Local validation before this PR: 196 frontend tests passed; typecheck, targeted
ESLint, Ruff, environment validation and migration-head checks passed; the
production build passed. Real-data browser checks covered 195 Turkish hotels,
all seven filter fields, combined and empty results, multi-facility selection,
search text, focus restoration, Escape, viewport changes and desktop isolation.
