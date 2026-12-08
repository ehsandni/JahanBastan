# Mobile hotel catalogue preview

Run the frontend on `http://localhost:3000`. If the public API has not yet been
updated with hotel filter metadata, an optional development-only upstream can
serve the mobile hotel list:

```text
MOBILE_HOTEL_CATALOG_API_BASE_URL=http://127.0.0.1:18081/api/v1
```

Set this in the ignored `frontend/.env.local` file and restart Next.js. The
upstream must expose the same paginated `GET /hotels` contract, including
`amenitiesDescription`, `diningDescription`, `serviceCategory` and `serviceType`.
Use a read-only database connection, disable background jobs and migration
startup commands, and expose the preview only on loopback. A remote loopback
preview can be reached through an SSH local port forward.

Only requests from the mobile hotel catalogue carry `x-mobile-hotel-catalog: 1`.
The gateway uses the optional origin only in development, only for `GET /hotels`
and only with that marker. Production, desktop, detail pages and all write
requests keep their existing upstream. A failed preview returns an error rather
than silently dropping metadata by falling back to an older public API.

Meal choices use the imported board basis (`serviceType`) where present.
Otherwise only explicit meal labels in `diningDescription` become choices;
restaurant descriptions do not become invented meal plans. Missing metadata
never creates a positive filter match. Hotel metadata arrives in bounded list
pages; no per-hotel detail requests are made for filtering.

Verify real data by comparing every listed hotel's metadata with one independent
read-only database query. Check every available option's membership and exercise
each field, combinations, empty results and clear/reset in mobile browsers.
Verify that desktop still uses the original catalogue and upstream.
