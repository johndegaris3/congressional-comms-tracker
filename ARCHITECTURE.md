# Statement-first architecture

The Next.js App Router application retains the navy sidebar, white cards, headshot directory and two tabs. It now uses patched Next.js 15.5.29, React 18, TypeScript, Tailwind and Node.js 24 SQLite. Analytics, exports, saved research and history are outside the interface.

## Directory

`lib/directory.ts` refreshes official Senate/House XML rosters and House office links. It validates source identities, matches House links by state/district/name, and upgrades published HTTP links to the same HTTPS office host. `directory:currentIds` controls current visibility while retaining historical research records. Cached rosters survive upstream failures.

`lib/member-metadata.ts` parses committee membership separately from roles, including Vice Chairman variants. `lib/member-search.ts` normalizes punctuation/diacritics and common first-name variants. Delegates and resident commissioners receive appropriate seat labels.

`/api/member-photo/[id]` accepts only an existing Bioguide ID. It tries the official Congress.gov thumbnail and canonical Bioguide portrait for that same ID, bounds downloaded JPEG size, and caches the image on persistent disk. Missing photographs produce initials. No guessed identity or generated image is used.

## Retrieval

A profile selection retrieves recent publications. A subject POST retrieves body-text matches from supported public WordPress APIs or advertised public GET search forms. Recent and query caches are separate and versioned.

`lib/subject-search.ts` retains a cursor for each API endpoint/term and HTML source. Each batch inspects two pages, with an explicit continuation button. Exhausted endpoints are skipped on later batches; failed page cursors remain retryable. Whole-word relevance is checked after retrieval, avoiding publisher stemming errors such as housing/House. Narrow concept dictionaries are disclosed; no AI service is invoked.

When office results are blocked or sparse, `lib/committee-sources.ts` resolves assigned committee websites from the official chamber directory. Up to two are ranked by subject using explicit policy-word rules. Committee results must contain relevant attributed words involving the member; incidental mentions alone are excluded. Blocked sources are never bypassed. Independent news/social/government-record discovery is not implied.

Each batch has a 55-second deadline, bounded response sizes, four-request article concurrency and at most two transient-timeout retries. A process-wide query concurrency cap and request limits bound work. A public reverse proxy must provide per-client abuse controls; this is not a distributed rate-limit service.

## Statement evidence

`lib/statement-text.ts` extracts complete paragraph text from supported article containers, omitting navigation and forms. Conservative rules distinguish explicit individual-speaker attribution, group attribution involving the member, and reproduced co-authored letter regions. A mention or letter-recipient identity is insufficient. Another speaker's relevant quote is not relabeled as publisher description.

Each evidence item stores the exact contiguous text span, offsets into normalized full text, attribution context and kind. Group words remain joint, and publisher descriptions remain descriptions. Source links and publisher dates stay on every result. Matching a published quotation is not audio authentication or a speaking-date assertion. The extractor can miss unsupported wording rather than invent attribution.

SQLite stores retrieved full text and evidence. The browser receives only display evidence, not redundant full documents. Re-fetches enrich only the app's own automatic records, preserving first retrieval time and explicit/manual research. Directory responses no longer download every stored publication.

Profiles prioritize readable text and citations, with concise coverage messages. Data Sources contains actual checks, errors, request URLs, pagination scope and last successful check. It is a supporting status view, not a browsing-history or research-management product.

## Operations

Node.js 24+, a persistent single-instance data volume, upstream HTTPS access, and an HTTPS reverse proxy with suitable timeouts and rate limits are required for public hosting. `PUBLIC_ORIGIN` supports canonical-origin validation behind a reverse proxy. Discovery request bodies are bounded and malformed/cross-origin requests are rejected. No provider API key or paid model is required. Optional broader discovery would need licensed search/platform access; optional semantic AI is not implemented.

The original version remains on its earlier feature branch. Runtime databases, downloaded photos, verification builds and credentials are excluded from committed source packages. See README.md and the current verification report for tested scope and limits.
