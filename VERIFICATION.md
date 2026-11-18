# Repair verification

## Diagnosis

The original downloadable ZIP omitted `app/api/data/route.ts` because the packaging script excluded all folders named `data`. The same broad ignore rule omitted that route from the initial Git baseline. The running original copy returned 404 for `/api/data`. Separately, running a production build reproduced `database is locked` due to concurrent module-level SQLite initialization.

## Implemented repair

- Primary `/api/records` endpoint and compatible `/api/data` alias, tracked in Git and retained in source archives.
- Lazy SQLite connections, busy timeout before schema changes, atomic initialization, atomic roster imports, existing-record preservation.
- Complete official House/Senate roster imports without API credentials, optional Congress.gov import, configurable official press API and RSS/Atom adapters.
- Structured database failures, Retry, connection status, and no misleading empty counts on failed reads.
- No default office, member or statement. New databases are empty. Office selection requires explicit product configuration. No user-personal context is used for source selection; AGENTS.md records this requirement.

## Executed checks

- `npm test`: 13 automated tests pass. Includes lazy initialization, eight simultaneous database initializations, explicit persistence/deduplication/foreign keys, official roster parsing, test-only adapter contract, optional configuration, no preselected office, CSV escaping, combined filters and date ranges.
- `npm run typecheck`: passed.
- `npm run build`: passed after the database repair and after removal of default content.
- Browser verification used the actual production Next server, not a simulated UI.
- Before removal of office defaults, UI imports fetched 539 profiles from live official House/Senate rosters and 20 live official API publications. Data persisted across a server restart. That source mapping is no longer a default; the final product requires explicit configuration.
- Browser checks passed: directory search; party/state filters; member profile; chronological feed; combined member/keyword/source/subject filtering; date exclusion and restoration; statement detail showing source URL, official publication time and retrieval time; duplicate-source rejection from the manual-entry form.
- Browser CSV download succeeded with a keyword filter. The downloaded CSV contained exactly the matching record with its original source URL, UTC publication time and verification label.
- A fresh database was opened through the final independent first-run UI: zero records, zero profiles, zero configured press APIs, no member preselected, and guidance to import rosters/configure sources.

## Boundaries and unverified items

- Browser access to the external source page was declined. A clicked original-source link opened the expected URL, but the destination page was not successfully inspected in the browser. No workaround was attempted.
- Successful creation of a new manual record through the browser remains untested; the duplicate-entry rejection was exercised without adding data.
- Mobile layout and full browser database-failure/Retry recovery have not been verified.
- Congress.gov key-based import was not exercised because no API key was supplied. Official roster import was exercised.
- No all-office communications archive, scheduled refresh, social-media collector, or automatic policy-topic classification is claimed. API/RSS collection requires explicit office mappings.
- Existing research databases are not cleared when removing previous defaults. Earlier downloaded ZIP versions do not change automatically.
- Changes remain on the feature branch. Main has not been merged.
