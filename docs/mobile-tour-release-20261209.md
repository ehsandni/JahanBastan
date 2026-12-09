# Mobile tour release — 2026-12-09

Country tour pages on phones now use a plain country heading, photo cards with justified descriptions, expandable departure cards and direct links retaining each departure ID. Mobile filter/sort chrome and the published-word suffix are removed; the tour follow-up form keeps its submission and authentication behavior with clearer mobile fields. Route fare cards include a branded search action.

Application commits: `226e945`, `a660d48`, and `f909287` are already on public main. This release gate validates them before production activation. The production overlay uses only their ten frontend application files on top of the current live source. Existing desktop layouts, private tour filtering/canonical behavior, payment request headers, backend, and unrelated applications are preserved. Independently committed flight-search files are not changed by this overlay.

Local validation passed: 199 frontend tests, TypeScript, ESLint, Ruff, environment validation and migration-head checks. Browser checks covered 320/357/390/444/639px, real departure links and return navigation, the alert form calendar, and equal desktop layout/styles against the current production version. CI and post-activation checks must pass before delivery.
