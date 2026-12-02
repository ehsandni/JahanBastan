# Rubi SEO service interface

Configure a dedicated cryptographically random `SEO_SERVICE_TOKEN` of at least
32 characters in the backend process and the matching worker secret in Rubi.
Use the private backend origin with TLS outside localhost, set `PUBLIC_SITE_URL`
to this deployment's public origin and run Alembic up to `20261202_seo_operations`.
The role in Rubi authorizes a user before calling the site's dedicated connector.

All operations are JSON POSTs to `/api/v1/seo/{operation}` authenticated with
a Bearer token and scoped to `site: "jahan-bastan"`.

- `inventory` accepts `data.limit` (1–100) and the preceding `data.cursor`.
  It returns published articles and current non-preview, visible catalog tours.
- `context` without `resourceId` returns the last received catalog revision
  and time. `read` and targeted `context` return a single item with its
  opaque version, selected public fields, and public-facing URL. Draft URLs
  are provisional and only become visible on publish.
- `draft` creates an article. Fields: title, lowercase ASCII slug, summary,
  body (Markdown), optional metaTitle/metaDescription, authorName and category.
  An omitted category uses the oldest existing category. An omitted author
  uses the site's editorial byline.
- `publish` targets a draft and accepts no body changes. `update` accepts
  the changed fields. A tour resource supports only title, summary and body.
  Internal notes, pricing and hidden status cannot be supplied.
- `rollback` restores the fields changed by the operation specified by
  `data.changeId`. Undoing a publication returns the article to its draft
  state. The saved version must still match.
- Send a fresh `requestId` per write, reusing it for an identical retry.
  `receipt` reads its original committed response using only `site`,
  `requestId` and an empty `data` object. An absent receipt returns 404.
  Every existing record write requires `resourceId` and `expectedVersion`.
  A revision conflict or reused request ID with changed arguments returns 409.
  The change and its replay receipt commit together.

For the database integration test, provide a disposable fully migrated
PostgreSQL database with no existing commerce receipt. Set
`SEO_TEST_DATABASE_URL` to its SQLAlchemy async psycopg URL and run
`python -m pytest tests/test_seo_management.py` from the backend directory.
