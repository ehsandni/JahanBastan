# Mobile destination release — 2026-12-09

Reviewed application commits are already on public main through 187dba9. This PR gates their production rollout with CI on the integrated source.

## Included
- Mobile destination editorial layout, four-section icon navigation and native snapping hotel cards.
- Tour disclosure circle icon matching the reference.
- Consistent mobile traveller comments across supported hotel, destination, article and service detail pages.
- Remove hotel comparison buttons site-wide as explicitly requested.

## Preservation and validation
The production candidate starts from the currently deployed frontend source. Only ten reviewed runtime files are merged into that snapshot. Production configuration, backend, payment/canonical logic, and independent coworker changes remain intact. Apart from the explicitly requested hotel comparison removal, destination desktop presentation is preserved.

Local validation: frontend tests, TypeScript, ESLint; Ruff, settings/environment test and Alembic head check. Browser checks cover mobile widths 320–639px, real hotel links, horizontal snap scrolling, section navigation/deep links, and shared comments on hotels, visa and articles. The candidate must build and pass an unchanged-file audit and preview checks before activation. Activation has a production-image guard and rollback.
