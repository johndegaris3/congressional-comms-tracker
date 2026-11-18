# Capitol — Congressional Communications Tracker

Next.js 14 App Router, TypeScript, Tailwind CSS, and persistent SQLite. Built for a single research workspace on a Node.js 24+ server with a durable writable disk. Source is provided; production certification and browser/build checks are pending because dependency downloads were blocked in the build environment.

## Run

```sh
cd congressional-tracker
npm install
cp .env.example .env.local
# Set ADMIN_TOKEN to a random secret of at least 24 characters.
npm run dev
```

Open http://localhost:3000. The development and production scripts bind to loopback intentionally. For production behind a TLS reverse proxy:

```sh
npm test
npm run typecheck
npm run build
npm start
```

Use Node 24+ (node:sqlite is required). Commit the generated package-lock.json after installation and use npm ci in deployment. Next.js 14 was explicitly requested; assess its support/security status and upgrade to a supported release before public deployment. Do not expose an unpatched server. This application is not deployed by this delivery. A conventional Node server is required; it is not a static site or Cloudflare Worker build.

## Configuration

- `DATABASE_PATH`: persistent SQLite file (default ./data/tracker.sqlite). Do not put this on an ephemeral/serverless filesystem. Use one application instance; back up through SQLite's backup facilities or stop the service before copying the database and WAL files together.
- `ADMIN_TOKEN`: at least 24 random characters, entered in Data sources or Add statement. Kept only in browser memory and sent as a Bearer token. Never use a NEXT_PUBLIC prefix. Restart after rotation.
- `CONGRESS_API_KEY`: obtain at https://api.congress.gov/sign-up/. Server-side only. Data sources → Import Congress.gov members fetches paginated current member metadata. Missing narrative biographies are explicitly marked unavailable with links to official profiles. Historical starter members are retained; directory import does not assert they are still serving. Member service term/retirement history is not modeled.
- `OFFICIAL_FEEDS_JSON`: JSON array of mappings. Example shape (replace with a real RSS/Atom URL published by the office): `[{"memberId":"B001319","url":"https://OFFICIAL-OFFICE.senate.gov/ACTUAL-FEED-PATH","subject":"Infrastructure"}]`. No example feed is enabled. Check that the feed exists and belongs to the mapped member. Restart, then Data sources → Sync official feeds. URLs must be HTTPS on .senate.gov or .house.gov; item links must share the feed hostname. Redirects are rejected. Dates missing from feeds are skipped, not guessed. Repeated URLs are deduplicated. Per-feed failures are reported while successful feeds are retained. Feed categories follow the configured subject; they are not AI classification. Feed items currently use Press release as communication type.

## Data and verification

The initial record is a historical, editorial summary of the July 29, 2024 Katie Britt I-10 infrastructure press release, checked against its original official page on November 17, 2026. It is not a verbatim quote. Publication time is unavailable and is not invented. The starter profile's role is contextual to this historical record; refresh directory data before current-member research.

`Source checked` means the original publication was reviewed for attribution and date, not that its assertions were fact-checked. `Official feed` means the configured office feed supplied the metadata; the administrator owns the member mapping. `Unverified` applies to every manual entry; the API ignores client attempts to supply a verified status. No automated verification promotion is provided. Original URLs and retrieval times are retained.

Congress.gov's member endpoint supplies profiles, not comprehensive statements: https://github.com/LibraryOfCongress/api.congress.gov/blob/main/Documentation/MemberEndpoint.md. Official feeds collect press releases. Speeches, interviews, social posts, committee material, and Congressional Record excerpts are supported as manual records with original links; platform-specific API collectors and Record-to-speaker attribution remain extension work. Respect platform permissions when adding adapters. The source interfaces are isolated in lib/sync.ts; add new adapters that normalize into the Statement type and preserve provenance. This app does not claim complete congressional coverage.

## Features and testing

1. Overview: open the seeded historical record; inspect summary, original URL, date precision and provenance in its detail dialog.
2. Directory: import members, search by name/state/party, and filter by state/party. Open a profile for its chronological communications.
3. Feed: combine keyword, member, subject, source and inclusive publication-date filters. Reset filters and check empty results. All records sort newest first; timezone is shown for timestamps, while date-only entries remain unchanged.
4. Add statement: set a configured admin token, select a member, enter a real publication and valid HTTP(S) URL. Confirm it persists on reload, is marked unverified, and that duplicate URLs and invalid fields are rejected. Never paste an unlabeled paraphrase as a quotation.
5. Export CSV: exports the current communication filters, including attribution, verification and retrieval fields. Leading spreadsheet formulas are neutralized. Directory-only filters do not affect communications export.
6. Analytics: frequency by month and subject counts reflect filtered collected records, not the member's total public activity.
7. Data sources: imports require the admin token. Invalid token, missing key, unavailable feed and unknown member produce errors. Refreshing the browser loses the token by design.

`npm test` runs real SQLite persistence/uniqueness/foreign-key checks, combined filter/date tests and CSV escaping/formula-injection tests without external credentials. `npm run typecheck` and `npm run build` validate TypeScript and Next integration. Browser and real API-key/feed smoke tests must be run in an environment with dependencies and credentials.

## Deployment boundaries

Read endpoints are unauthenticated; protect the whole workspace with a VPN or reverse-proxy identity gate if it is private. Write endpoints require the shared admin token and same-origin browser requests. This is a single-workspace tool, not multi-tenant SaaS. Before broad production use, add identity/RBAC, durable audit history, request rate limits/body limits at the proxy, scheduled import jobs and monitoring, security review and a supported framework version. Official-source fetching is server-configured and allowlisted, times out after 15 seconds, rejects redirects and checks response size after download. Use outbound firewall controls for stronger SSRF/memory protection. Imports can exceed short serverless timeouts; use a persistent Node process. Member images are remote official images with an initials fallback.

No generated statements, fake charts, invented biographies or fabricated current-event activity are included.
