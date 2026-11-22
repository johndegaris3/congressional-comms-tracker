# Current architecture

Next.js App Router serves a client directory/profile interface and Node.js source-retrieval endpoints. SQLite stores member identities, preserved research records and versioned retrieval caches. All source integration and credentials run server-side. New installs contain no fabricated or preselected communications.

## Core flow

`/api/records` automatically refreshes official membership, assignments and roles, returns current identities and operational source status. Selection calls `/api/discover`. A subject search includes `from` and `to`; validated publication dates form part of the cache key and publisher API requests. Related terms only assist body-text relevance.

`lib/subject-search.ts` independently collects office archive evidence, assigned-committee evidence where needed, and optional Brave-indexed evidence. Office-linked reporting is fetched separately. Individual failures remain in coverage reports without erasing successful source results. Advertised pagination retains per-endpoint/term cursors. Deadlines/candidate caps and missing web credentials make coverage partial rather than a false absence claim.

`lib/web-discovery.ts` owns the documented Brave request contract, server-only token header, dated query and explicit publisher allowlist. Search results supply URLs only; article retrieval, publication-date checks, relevance and attribution happen on the accessed page. The live indexed integration remains unverified without an operator key. News pages cannot turn this service into an arbitrary URL proxy, and challenges/blocked responses are not bypassed.

`lib/statement-text.ts` retains article paragraphs and conservative, contiguous evidence spans with explicit member attribution, same-speaker quote continuations, speaker-labelled transcript turns or co-author evidence. Staff/doctor/interviewer words and unestablished speaker changes are excluded. `lib/statement-results.ts` removes non-statement items from readable results and deduplicates repeated exact words, retaining additional source citations. Headlines and unavailable text do not count as statement successes. Full article bodies are stripped from API responses; selected evidence and attribution context remain.

`lib/member-photos.ts` resolves named House Clerk profiles, identity-keyed Congress/Bioguide images and constrained named office biography portraits. It caches bounded signature-checked files and records exact source provenance. `scripts/audit-photos.mjs` traverses every current identity. Availability/source mapping and visual screening are distinct from independent facial authentication.

## UI and persistence

Only Member Directory and Data Sources appear in the main navigation. Profiles focus on readable statements, publication dates, source types, citations and concise coverage messages. Unverified/unreadable candidates are separate. Data Sources shows supporting status and the latest operational check, rather than an inline past-search list.

`/history` is a supporting page using browser-local storage for searches and opened citations, with a return link to Data Sources. It is not a shared server browsing-history endpoint. Server retrieval caches and operational source reports are separately retained. No secrets are exposed through client configuration.

Automatically retrieved records may be enriched; explicit existing research is preserved. A new branch preserves the prior version. Production requires Node 24+, one persistent SQLite/photo volume, HTTPS proxy, appropriate request/rate limits and backups. Broader web discovery additionally requires `BRAVE_SEARCH_API_KEY`; AI is not a prerequisite.
