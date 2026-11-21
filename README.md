# Capitol — automatic congressional communications discovery

Search a member → automatically retrieve accessible official communications → filter results → open original citations.

## Run

Node.js 24+ is required.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. If occupied, use `npm run dev -- --port 3201` and open http://localhost:3201. Keep the terminal running.

No .env file, API key, administrator token, roster import, uploaded research or individual office-source configuration is required for the main workflow. Internet access to the public official sources is required.

## Use

1. Wait for the official directory to load automatically. Search **Find any member of Congress** by name, state or chamber.
2. Select the matching member. The app discovers the official office's supported APIs, advertised feeds and news pages and retrieves dated publications.
3. Read **Source coverage & retrieval**. It shows actual retrieval time, count, failed/empty sources, skipped records and collection limits. Open **Sources checked** for the individual URLs and outcomes.
4. Filter the feed by keywords, member, source, subject and publication-date range. Subject tags are keyword categories, not AI analysis.
5. Open a statement detail or **Original source** to inspect the citation. Publisher text is labeled **Publisher excerpt · not a direct member quotation**. No AI summaries are generated.
6. Use **Refresh communications** to recheck sources, or use the cached result within 15 minutes. CSV exports retain active filters, provenance and text type.

The directory covers current members in the official rosters, including delegates/resident commissioners where supplied. Existing historical profiles/records are preserved; complete service-term history is not modeled.

## Coverage boundaries

This first workflow searches official office publications only. It is not a complete archive of everything a member has said. Coverage varies with office source availability and page structure. A blocked/unsupported source produces a visible failure, not invented results or an assertion that the member has been silent. Individual retrievals are limited to 12 publications and two news sections. Social media, third-party interviews, committee publications and Congressional Record attribution are not implemented here.

Some headshots and narrative biographies may be unavailable. Initials and explicit unavailable text are used instead of invented profiles. Publication dates, original links and retrieval timestamps are retained. Office publication is source attribution, not independent fact-checking of its assertions.

## Optional operator settings

Copy `.env.example` to `.env.local` only when overriding defaults:

- `DATABASE_PATH`: persistent SQLite file; defaults to `./data/tracker.sqlite`. Do not use ephemeral production storage.
- `ADMIN_TOKEN`: at least 24 random characters, only for optional manual statements in Source coverage → Advanced research tools. It is not used by automatic collection.
- `CONGRESS_API_KEY`: optional legacy Congress.gov import; not needed for automatic directory discovery.

Earlier per-office mappings remain supported by legacy administrator endpoints for compatibility, but the main workflow does not read or require those mappings. Do not expose credentials through NEXT_PUBLIC variables.

[ARCHITECTURE.md](ARCHITECTURE.md) documents reusable components, the new data flow, public sources, external-service/credential requirements, security bounds and future coverage needs.

## Validate and build

```sh
npm test
npm run typecheck
npm run build
npm start
```

Tests use isolated databases and clearly marked test-only fixtures, never fabricated records in the running product. See `VERIFICATION.md` for actual browser tests and remaining limits.

A conventional persistent Node server is required; this is not a static export. Scripts bind to loopback. Protect private research deployments with an identity gateway/VPN. Next.js 14 was retained as requested; review its security/support status before public deployment. SQLite is intended for a single workspace instance. Back up through SQLite facilities or stop every instance before copying database/WAL files together.

## Source versioning

The previous product is preserved on `fix/reliable-congressional-data`. This overhaul is on `feature/automatic-communications-discovery`. Do not merge into main without approval.

`npm run package -- /absolute/path/congressional-tracker-automatic.zip` archives committed HEAD without secrets, runtime databases or dependencies. Commit intended source first. A separate overhaul archive avoids replacing the previous edition.
