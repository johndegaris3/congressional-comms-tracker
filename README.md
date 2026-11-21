# Capitol Signal — Congressional Communications Tracker

Two tabs: **Member Directory** and **Data Sources**. Official roster and office discovery require no user imports, per-office configuration, or API credentials.

## Launch

Use Node.js 24 or newer. Open Terminal in the extracted `congressional-tracker` folder, the folder containing `package.json`:

```sh
npm ci
npm run dev
```

Open http://localhost:3000 and leave Terminal running. If occupied, run `npm run dev -- --port 3301` and open http://localhost:3301. An ENOENT/package.json error means Terminal is in the wrong folder.

For a production build, stop the development server first:

```sh
npm run build
npm start
```

Internet access to official congressional websites is required. No `.env` is necessary for the primary workflow. SQLite defaults to `./data/tracker.sqlite`. Set `DATABASE_PATH` to a writable persistent file when deploying; this is a single-server application, not a shared serverless database deployment.

## Use

1. Wait for official House/Senate rosters, office links, committee assignments and leadership lists to load automatically.
2. Combine chamber, party, state, committee, committee-leadership and congressional-leadership filters. Name search accepts tokens such as “Adam Schiff” despite a middle initial in the official roster.
3. Click a headshot. Recent official communications are retrieved on demand, newest first.
4. Enter a subject and choose **Search sources**. This searches supported public office archives beyond the initial recent feed. Related concepts use a small disclosed vocabulary, not AI. For example, energy searches energy, oil and electricity; Iran searches Iran, Iranian and Tehran.
5. Filter the retrieved results by publication date. Open **original publication** directly from each feed card.
6. Read retrieval status and expand **Sources checked**. Data Sources supplements these citations and lists directory-source status and last successful checks.

All automatic text is labeled **Publisher excerpt**, with whitespace normalized and truncation indicated. It is not asserted to be a verified spoken quotation. No AI summaries or fabricated statements are generated. Original publisher dates are retained; date-only sources are never assigned invented times/timezones. The feed and date filters use the publisher’s calendar date where supplied, otherwise the stored UTC calendar date; explicit UTC timestamps are retained and available on the date tooltip.

## Coverage and services

Public official sources:
- Senate XML roster and Senate committee-assignment/leadership pages.
- House Clerk XML roster/committee assignments; House office directory and leadership page.
- Each member’s directory-linked office website: discovered WordPress publication APIs, advertised feeds, news pages and supported same-office GET search forms.
- Congress.gov image URLs for headshots; unavailable images fall back to initials.

No paid discovery service or AI credentials are required or enabled. This is bounded official-site retrieval, not general semantic AI search. A future AI query-expansion service would require an operator-configured API key and separate validation; it is deliberately not presented as working functionality here.

Recent collection: up to 12 publications and two news sections. Subject search: up to three disclosed terms, two publication types, first 30 matches per term/type; generic public-search fallback follows at most 24 dated communication candidates from first result pages. Requests stop after 45 seconds. Newest-first sorting applies to retrieved results, not a promise of an exhaustive archive. Searches are cached for 15 minutes; roster metadata refreshes daily. Source failures are shown explicitly, including blocked websites and unsupported search forms. No results means no usable matches in the stated scope, not that the member said nothing.

Social media, third-party interviews, committee publications and Congressional Record communications are not yet searched. Committee/leadership data is as published by official sources; unavailable metadata does not match role filters. Official rosters may lag real-world changes; the application reports refresh status. Current-roster IDs determine directory visibility while historical stored records are preserved. Narrative biographies and some headshots may be unavailable.

Legacy manual/import/export backend endpoints remain for compatibility, but they are not part of this focused interface. `ADMIN_TOKEN` and `CONGRESS_API_KEY` in `.env.example` are optional legacy operator settings, not prerequisites for the directory/profile workflow. Do not expose secrets with NEXT_PUBLIC variables. See [ARCHITECTURE.md](ARCHITECTURE.md).

## Verify

```sh
npm test
npm run typecheck
npm run build
```

Browser acceptance: directory → Senate + Democratic → search Adam Schiff → select headshot → energy/oil/Iran → inspect chronological results, date range and original citations. Repeat House + Republican → Aaron Bean → energy. Also test a nonsense subject, incompatible filters, failed/unsupported sources and Data Sources. Live network outcomes vary; review coverage before drawing conclusions.
