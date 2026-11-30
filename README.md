# Capitol Signal — Congressional Communications Tracker

Select a member → enter a subject and publication range → read attributed words → open supporting evidence.

The two main tabs remain **Member Directory** and **Data Sources**. History is a supporting page reached from Data Sources.

## Current readiness and required service

Official office and committee retrieval works without credentials. **Broader cross-site discovery requires an operator Brave Search API key. Without it, subject searches are explicitly incomplete.** A few successful office searches do not establish comprehensive public coverage. No AI/model key is required or used.

The current build has not been approved as a complete public product: live indexed web discovery cannot be verified until an operator key is configured, blocked/unsupported sources still limit coverage, and official portrait identity mapping is not independent authentication of every face. See `VERIFICATION-EVIDENCE-SEARCH.md` and the individual rows in `PORTRAIT-AUDIT.md`.

## Directory data sources

Set the server-only `API_DATA_GOV_KEY` in `.env` and restart Next.js. Congress.gov supplies current membership, Bioguide identifiers, names, party, chamber, state, district, official portrait URLs, office URLs and available current leadership. The key is sent in an `X-Api-Key` header, never a URL. The initial refresh uses three list requests plus one detail request per member, with up to eight concurrent detail requests. Details are cached by the API update timestamp. Complete pagination and unique identities are validated before updating the current member list; stored communications are preserved.

Congress.gov's member API does not supply committee assignments or comprehensive chamber/party leadership. Official House Clerk and Senate publications supplement those fields. The existing House/Senate roster files provide membership only when Congress.gov fails or returns an incomplete roster. The House file also supplies committee metadata when Congress.gov succeeds. Source failures remain visible in Data Sources. Existing official-photo fallbacks remain available for missing or inaccessible API portraits.

## Run locally

Use **Node.js 24+**. Open Terminal in the extracted `congressional-tracker` folder containing `package.json`:

```sh
npm ci
npm run dev
```

Open http://localhost:3000 and keep Terminal running. If the port is occupied, use `npm run dev -- --port 3501` and open http://localhost:3501. An ENOENT/package.json error means Terminal is in the wrong folder.

Configure broader discovery by copying `.env.example` to `.env.local` and setting the **server-only** `BRAVE_SEARCH_API_KEY`. Obtain a key at https://api-dashboard.search.brave.com/ . Restart the server after configuration. Never put this key in a NEXT_PUBLIC variable or browser field. The application sends one indexed search request per requested batch, then fetches supported candidate publications itself. It never treats snippets as statement evidence.

Brave's published Search plan at verification time is $5 per 1,000 requests, with $5 monthly credits; review the current plan and operator terms before enabling it. No account was created, payment authorized, or service purchased during development. Hosting and bandwidth costs are separate.

For production:

```sh
npm run build
npm start
```

Development and production use separate build folders. The maintained runtime is Next.js 15.5.29 with React 18, TypeScript and Tailwind; the earlier versions remain on their preserved Git branches.

## Search and readable results

- The official House and Senate rosters refresh automatically, with alphabetical browsing and combinable filters. No user imports or office-specific setup are required.
- Enter a subject and publication start/end dates together, then select **Search sources**. Dates remain in the form and participate in retrieval and cache identity. WordPress archives receive inclusive calendar-day bounds; all returned dates are rechecked against publisher metadata. HTML sources are searched and their advertised archives are inspected within the stated limits.
- Search examines publications beyond the initial recent feed. **Load more from sources** follows advertised continuation pages where supported and retains discovered article URLs deferred by batch limits. Interrupted search-page cursors remain retryable. A batch is bounded by 65 seconds, two publisher pages per term/type and candidate limits; it is never exhaustive.
- Successful statement cards show **Published**, **Statement**, **Source**, and **Link to Source**, newest publication day first. A date is a publication date, not an inferred speaking date. Missing publication times remain unavailable.
- Individual quotations, co-authored statements/letters, and news-reported quotations have distinct labels. Context explains publisher attribution. A chief of staff's statement, a doctor's quotation or an interviewer's turn cannot become the member's words merely because the member is mentioned.
- Publications lacking readable attributable text are separated under **Other discovered publications — statement text not verified**. They are not counted as readable statement results. Any displayed publisher description is labeled as prose, not a quotation.
- Repeated exact normalized quotation spans are deduplicated, preferring directly accessed official evidence. Additional supporting coverage remains linked. This does not reliably identify every partly overlapping excerpt of a longer statement.

The extractor is conservative and can omit valid statements. Text is checked as a contiguous span of the retrieved publication after whitespace normalization; that does not authenticate audio or independently fact-check the claim. No generated statements or AI summaries are produced.

## Discovery coverage

Implemented paths:

1. Public office WordPress APIs, advertised RSS/Atom with article-text hydration, linked news archives and public GET search forms. Query-based archive URLs and common congressional CMS article layouts are supported.
2. Assigned committee sites resolved through official chamber directories when office results are sparse or blocked. An incidental mention alone does not qualify as an attributable committee statement.
3. Brave Search candidate discovery, when configured, across official sites and a small explicit reputable publisher set in `lib/web-discovery.ts`. Supported news/interview pages are retrieved directly, publication dates checked, and speaker-attributed text extracted. Outbound reporting citations in office articles are also tried independently.
4. Original social-post links embedded in accessed reporting are preserved. A quotation reported by that outlet remains **reported evidence**, not an independently confirmed original post.

Some sources block research clients, require authentication, omit reliable dates, or provide only video/PDF material. The app does not bypass challenges, paywalls or access restrictions. PDF/video transcription and comprehensive social-platform or Congressional Record discovery are not enabled. Unsupported publishers are excluded by a server-side source allowlist; do not change it to accept arbitrary user URLs.

A source failure never removes successful results from other paths in the same search. Retries/continuation retain successful prior results for the same subject/range. Empty results are distinguished from an incomplete or failed search. Narrow related-term expansion is disclosed and assists relevance; it is not represented as semantic AI or a substitute for a web index.

## Portraits and audit

Every current roster identity was checked, not just a sample. The final availability audit found 539/539 official images. All final portraits were visually screened in nine contact sheets for obvious errors. `PORTRAIT-AUDIT.md` lists each member, Bioguide identity, image URL and identity basis, and states the remaining verification limits.

Named House Clerk profile images are preferred for House members. Congress.gov and Bioguide portraits use the exact roster Bioguide ID. Official office fallbacks require a named image or portrait on a matching biography page. The initial unresolved cases—Armstrong, Soto, Gottheimer and Cloud—were repaired through these generic paths. Another person's image, a generated portrait, an unlabelled social preview or a generic logo is never substituted; initials remain the fallback.

Images are signature checked, bounded at 8 MB, cached in `photos-v3` beside the database and rejected when byte-identical to a different current member's cached image. Available images refresh after seven days; failures retry after six hours. A complete identity/source mapping and visual screening is **not independent facial authentication of every member**.

Re-run the availability audit after directory refresh:

```sh
DATABASE_PATH=./data/tracker.sqlite node --import tsx scripts/audit-photos.mjs /tmp/portrait-audit.json --refresh
```

## Data Sources and History

Data Sources contains coverage, configuration state, roster/portrait checks and the latest operational retrieval status. It does not list past searches inline.

**History** opens `/history` with a clear return link. It records up to 200 searches and opened supporting publications in this browser's local storage. Earlier activity is not reconstructed and history is not synchronized between devices. The server separately caches public-source retrievals and source checks for operation; browser history is not a server research account. Storage denial must not block search or citation navigation.

## Hosting and checks

Use one Node.js 24+ instance with a persistent writable volume for SQLite, WAL files and `photos-v3`. Set `DATABASE_PATH` to an absolute persistent path. Put an HTTPS reverse proxy in front of the loopback-bound service; configure `PUBLIC_ORIGIN`, a request timeout above 70 seconds, body-size limits, per-client rate limiting and backups. Application retrieval limits are per process, not a distributed abuse-prevention system. Do not use an ephemeral/read-only serverless filesystem or multiple replicas sharing this SQLite file.

Existing stored research is preserved. Only automatically retrieved records are enriched on re-fetch; explicit/manual research is not overwritten. Test databases, photographs, credentials and browser history are excluded from source packages.

```sh
npm test
npm run typecheck
npm run build
npm audit
```

No public deployment, DNS configuration or load test was performed. Analytics, exports, saved research and unrelated expansion remain out of scope.
