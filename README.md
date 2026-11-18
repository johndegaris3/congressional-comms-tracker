# Capitol — Congressional Communications Tracker

Next.js 14 App Router, TypeScript, Tailwind CSS, and persistent SQLite. Single-workspace research application for Node.js 24+ with a durable writable disk.

## Run

```sh
npm ci
cp .env.example .env.local
# Edit .env.local: replace ADMIN_TOKEN with a random secret of at least 24 characters.
npm run dev
```

Open http://localhost:3000. If another copy is already running, use `npm run dev -- --port 3101` and open http://localhost:3101. Keep the terminal open. Reads work without credentials; imports and manual writes require the configured token, entered in the app's Data sources or statement form. The token is held only in browser memory.

For production on a single Node server behind a TLS reverse proxy:

```sh
npm test
npm run typecheck
npm run build
npm start
```

The scripts bind to loopback intentionally. This is not a static export or Cloudflare Worker build. Next.js 14 was explicitly requested and has been retained; assess framework support and security before any Internet-facing deployment. Read endpoints are unauthenticated. Protect a private workspace with a reverse-proxy identity gate or VPN. This is not multi-tenant SaaS.

## Get real records

1. Open **Data sources**. Check Database and Administrator writes status.
2. Enter your configured administrator token.
3. Click **Import official rosters**. This retrieves both official House and Senate XML rosters without an API key, validates both, and atomically stores their member profiles.
4. Explicitly select the offices this product should cover, configure `OFFICIAL_PRESS_APIS_JSON` or `OFFICIAL_FEEDS_JSON` in `.env.local`, and restart. No office is preselected. Then click **Sync official press releases** or **Sync configured RSS/Atom**. Imports preserve original publication dates, source URLs and attributed text.
5. Open the directory, select a member, and search/filter the communications feed. Most member profiles will have no communications until an office source is configured. A populated directory does not imply nationwide communications coverage.
6. Repeating a sync preserves existing entries and avoids duplicate source URLs. Counts, skipped items and source failures appear in the result. No fake activity is generated when a source fails.

Some offices use custom WordPress content types that do not appear in their generic RSS feeds. An empty feed is reported instead of being treated as a successful collection. Configure a verified endpoint published by the explicitly selected office.

## Configuration

| Setting | Purpose |
| --- | --- |
| `DATABASE_PATH` | Persistent SQLite file, default `./data/tracker.sqlite`. Existing schemas/records are preserved. Never use an ephemeral filesystem for production. |
| `ADMIN_TOKEN` | Random secret, minimum 24 characters, server-side only. Restart after changes. Never use a NEXT_PUBLIC prefix. |
| `CONGRESS_API_KEY` | Optional. Enables the separate Congress.gov member import. Not required for official roster import. Obtain at https://api.congress.gov/sign-up/. |
| `OFFICIAL_PRESS_APIS_JSON` | Array of explicitly selected office mappings. Empty by default. Each entry requires `memberId`, `url`; optional `subject`. Mapping must belong to the member's office. |
| `OFFICIAL_FEEDS_JSON` | Optional array of official RSS/Atom mappings (`memberId`, `url`, optional `subject`). |

No default press API mapping is supplied. Each configured mapping requires a real Bioguide `memberId` and a verified official `url`, plus an optional `subject`. Configure only offices explicitly selected for the product.

Supported press APIs must expose WordPress-style `title.rendered`, `excerpt.rendered` or `content.rendered`, `date_gmt`, and `link`. RSS/Atom and press APIs are separate adapters. URLs are restricted to official congressional HTTPS hosts, standard port, no embedded credentials and no redirects. Responses have a 15-second timeout and a streaming 5 MB size cap. Article links must share the configured office hostname. Missing dates/titles and mismatched links are skipped, never invented. The API reports skipped counts. Publication excerpts may include office staff narrative; they are not labeled as direct member quotes.

## Data accuracy and coverage

- Senate roster: https://www.senate.gov/general/contact_information/senators_cfm.xml
- House roster: https://clerk.house.gov/xml/lists/MemberData.xml
- Congress.gov member API: https://github.com/LibraryOfCongress/api.congress.gov/blob/main/Documentation/MemberEndpoint.md

Official roster records include source provenance, retrieval time, party, state and district. House rosters can include delegates/resident commissioners and omit vacancies. Roster imports update matching Bioguide IDs but retain older profiles and historical statements. They do not model complete service terms or remove retired members. Narrative biographies unavailable from the roster are explicitly marked unavailable. Official headshots are requested remotely and fall back to initials if missing.

New databases contain no starter member or statement. Existing records from earlier versions are preserved rather than silently deleted. Imported records retain source publication times and actual retrieval timestamps. Personal background and prior conversations must not influence product content or source selection; see AGENTS.md.

Verification labels:

- **Source checked:** original historical publication reviewed for attribution/date; claims are not fact-checked.
- **Official API / Official feed:** metadata and excerpts came from a configured official source; not independent fact-checking. Administrator owns member attribution mappings.
- **Unverified:** every manual entry. The write API does not accept client-supplied verification promotion.

Policy themes reflect configured categories, not automated topic inference. Unspecified subjects remain Uncategorized. Social media, interviews, speeches, committee publications and Congressional Record excerpts support manual linked entries only; their automated collectors are not implemented. There is no automatic refresh scheduler or complete archive/backfill. Syncs are user-triggered.

## Reliability changes

The original downloadable ZIP incorrectly excluded *every* directory named `data`, removing `app/api/data`. The original `.gitignore` also matched that application route. The running preview therefore returned 404 before touching SQLite. The repaired UI uses `/api/records`; `/api/data` remains a compatible alias. `.gitignore` now excludes only `/data/`. `npm run package` uses the committed Git tree and explicitly requires both routes; it does not filter generic directory names.

Separately, original module-level SQLite initialization caused parallel Next build workers to contend for schema/seed writes and fail with `database is locked`. Database connections now open only when requested, reuse one connection per path/process, wait for contention before schema changes, and initialize the schema in one transaction without inserting default content. Imports are atomic per roster refresh; duplicate source URLs and foreign keys remain enforced. Builds do not initialize the database.

The records API returns a structured HTTP 503 on database failures. The UI distinguishes load failures from valid empty results, provides Retry, suppresses uninitialized zero counts, and retains a labeled last successful snapshot if refresh fails. Invalid optional press configuration cannot hide valid stored records. Config/status responses never include secrets.

## Validation and maintenance

`npm test` checks filters, CSV quoting/formula protection, persistence and foreign keys, lazy initialization, eight-process concurrent initialization, route packaging protection, official-source fixture parsing, timestamp/link fidelity, source URL restrictions, and malformed optional configuration. Roster fixtures are complete official source snapshots; the isolated adapter-contract fixture is synthetic test input, never application data. Their capture details are in `tests/fixtures/README.md`.

`npm run typecheck` and `npm run build` check TypeScript and Next integration. `VERIFICATION.md` records the actual browser/API checks and their limits. For manual testing: import rosters/press releases, open member profiles/details/source links, combine filters, export CSV, reload and confirm persistence. Test writes against a separate DATABASE_PATH, not a working research database.

Back up SQLite using its backup facilities, or stop all application instances before copying database/WAL files together. Use a single persistent application instance; horizontal/serverless deployment requires a different managed storage architecture. Before broad production use, add identity/RBAC, rate limits, audit history, scheduling/monitoring and a security review. Existing imports preserve historical records rather than silently deleting them.

## Package a reviewed commit

```sh
npm run package
```

This archives HEAD into `../congressional-tracker.zip`. Commit intended source changes first; credentials, SQLite databases, dependencies and build output are excluded because they are not tracked. Feature-branch changes must be reviewed before merging into main.
