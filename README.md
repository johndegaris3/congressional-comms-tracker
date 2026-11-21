# Capitol Signal — Congressional Communications Tracker

Find a member → search a subject → read attributed words → open the source.

Two tabs: **Member Directory** and **Data Sources**. No account, imports, office configuration, paid API, or AI key is needed for the core workflow.

## Run locally

Node.js **24+** is required for SQLite. Open Terminal in the extracted `congressional-tracker` folder containing `package.json`:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Keep Terminal running. If occupied, run `npm run dev -- --port 3401` and open http://localhost:3401. ENOENT/package.json means Terminal is in the wrong folder.

For production, stop the development server, then:

```sh
npm run build
npm start
```

The runtime was upgraded to Next.js **15.5.29**, retaining React 18, TypeScript and Tailwind. The previous Next.js 14 version remains on its original Git branch. Internet access to official congressional sites is required.

## Core workflow

1. Browse automatically refreshed House and Senate rosters. Name search ignores middle initials, punctuation and diacritics and supports common first-name variants. Combine chamber, party, state/territory, committee and leadership filters.
2. Select a headshot. Recent publications load automatically. If the office is unavailable, enter a subject to try the assigned committee fallback.
3. Search a subject, such as Alex Padilla → oil or Ann Wagner → housing/mortgage. Searches inspect article bodies beyond the recent feed. Related terms are narrow and disclosed in Data Sources. For example oil expands to petroleum/crude, not general electricity; housing expands to mortgage/homeownership, not House.
4. Read the text, newest first, with source/date attached. Date filters apply to the retrieved set. **Load more from sources** continues the publisher archive where another page is advertised. A batch can be partial if requests time out or a retrieval limit is reached.
5. Open the supporting source and, when useful, expand **Publisher attribution** to inspect the context used for attribution. Profile messages are concise; technical requests, outcomes, limits and last successful checks live in Data Sources.

## What the labels mean

- **Exact words attributed to [member]**: a contiguous text span in the retrieved publication, with explicit publisher attribution or a preceding member-statement introduction. Whitespace is normalized. This verifies the text against the publication; it does not independently authenticate audio, establish a speaking date, or fact-check the claim.
- **Joint statement / letter**: words the publication attributes to a group including the member. They are not labeled as that member's individual quotation.
- **Publisher description**: retrieved publisher prose relevant to the subject when no safely attributable matching quotation was established. It is neither the member's verified words nor an AI summary.

The conservative rule-based extractor can miss valid quotations. It deliberately prefers a description or omission over guessing a speaker. No generated statements or AI summaries are produced. Publication dates use the publisher's calendar day where supplied. Explicit timezone-bearing publication timestamps are retained; missing times are not invented. Feed-only items with only modification dates are skipped.

## Directory and images

Official sources are the Senate XML roster, House Clerk XML roster, House office directory, and published committee/leadership lists. Full-roster identities are compared separately from sampled photo/citation checks. The official roster itself can lag real-world changes; the app displays its refresh time and preserves cached data during outages.

Official HTTP office links are upgraded to the same HTTPS host; redirects remain restricted to the same office. Committee-role suffixes such as Vice Chairman are stored as roles, not part of the committee name. Delegates and resident commissioners are labeled accordingly.

Photos are retrieved server-side using the member's exact Bioguide ID: Congress.gov first, then the official Bioguide portrait. Images are cached on disk. No image of another identity or generated portrait is substituted. Initials appear if both official sources are unavailable. Cache failures are retried after six hours.

## Coverage and credentials

Implemented paths:

- Office public WordPress APIs, with body text and two archive pages per term/type per batch.
- Advertised public GET search forms, following same-source next-page links. Up to two result pages and 36 candidate article fetches per term per batch.
- Advertised RSS/Atom and linked news pages for recent communications.
- Assigned committee websites resolved through official chamber directories when office results are blocked or sparse. Up to two committee sites are tried. Committee results require both subject relevance and an attributable quotation involving the selected member; mere mentions are insufficient.

Each subject batch is bounded by a 55-second deadline, per-request limits, a small concurrency cap and at most two retries for transient timeouts. Up to 20 batches can be requested; this is not exhaustive historical coverage. Successful results are retained when another source fails. Search and recent caches are separate and versioned. Automatic stored records can be enriched on re-fetch; explicit/manual research is never overwritten or deleted.

There is **no automatic general-news, social-platform, Congressional Record, PDF or video-transcript discovery** in this release. Office-hosted republished news may appear, with its actual accessed source attached. Access restrictions are not bypassed. A blocked office and unsupported committee searches can still leave no usable evidence. Licensed broader search/platform APIs would require appropriate access and possibly usage fees. Optional semantic AI could use a local model or an operator API key, but is not a prerequisite and is not presented as enabled here.

Analytics, exports, browsing history and saved research are deliberately absent from the user interface. Legacy protected administrator endpoints remain for compatibility, not as required setup.

## Hosting a small public instance

Use a single Node.js 24+ service with a persistent writable volume:

```sh
DATABASE_PATH=/persistent-data/tracker.sqlite npm start
```

This keeps the SQLite database, WAL files and the sibling `photos` cache off ephemeral storage. Back up the entire data directory consistently. Do not use a read-only or ephemeral serverless filesystem or multiple replicas sharing this SQLite file.

Set `PUBLIC_ORIGIN` to the canonical public HTTPS origin when a reverse proxy changes the upstream protocol or host. Put an HTTPS reverse proxy in front of the loopback-bound service. Permit upstream government HTTPS access. Configure a request timeout above 60 seconds, request-size limits and per-client rate limiting at the proxy; application limits are per process, not a distributed abuse-prevention service. Disable public development mode. Keep legacy administrator tokens unset unless those endpoints are deliberately needed. No secret belongs in a NEXT_PUBLIC variable.

No paid retrieval or model service is required. Hosting, persistent disk, backups and outbound bandwidth have operator-dependent costs. This repository does not purchase hosting, configure DNS, expose a public endpoint or provide a load-tested multi-instance deployment. Re-run the dependency audit before deployment and keep the patched runtime current.

## Validate

```sh
npm test
npm run typecheck
npm run build
npm audit
```

Browser acceptance: Padilla → oil; Wagner → housing/mortgage; another member → uncommon subject; compare quote spans, speaker/group attribution and dates with original sources. Test date filtering, archive continuation, an unmatched subject, a blocked office and committee fallback. Inspect coverage in Data Sources. Sampled verification does not establish success for every office, photo or source type.
