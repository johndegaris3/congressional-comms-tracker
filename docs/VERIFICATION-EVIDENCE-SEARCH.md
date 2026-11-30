# Date-aware statement search verification

Feature branch: `feature/date-aware-evidence-search`. Prior version preserved on `feature/statement-first-reliability` at `28374c7`. No merge into main and no public deployment.

**The requested product is not marked complete.** Official-source workflows now produce readable evidence in the tested cases. Broader independent discovery still needs an operator `BRAVE_SEARCH_API_KEY` and a live indexed integration test. Official portrait mapping and full visual screening do not independently authenticate every person's face.

## Diagnosis and implementation

1. Dates were cleared on form submission and never reached discovery. They now remain in the form, participate in cache identity, constrain publisher API requests and are rechecked against publisher calendar days. Retrieval permits exclusive publisher timestamp boundaries before applying the inclusive date filter. Date changes require a new Search sources submission; the result heading shows the applied range.
2. Bounded office keyword searches were being treated too much like full discovery. A documented server-side Brave Search adapter now supplies indexed candidate URLs when configured. Supported publications are fetched directly; snippets never become quotations. Without credentials every subject batch remains incomplete, including continuation batches. Independently linked reporting is also attempted. The public GDELT news index was probed but did not respond reliably here and was not shipped as a simulated working integration.
3. The extractor missed congressional CMS layouts, including Murphy's ArticleBody/RawHTML and House bodycopy/headline structures. It now reads those bodies, preserves same-speaker quote continuations and supports explicit speaker-labelled transcripts. A related-story time element can no longer override Massie's own November 9 publication metadata.
4. Browser testing exposed a staff-attribution error in the November 1 Murphy hospitalization update. A chief of staff mentioning the senator is no longer enough to establish statement ownership. The November 6 discharge statement's three member paragraphs remain readable; the doctor's quotation and the separate staff update are excluded from member results.
5. Advertised query-based archive links were discarded, hiding Massie's publications behind a failed search index. Those links and their next pages are now followed with independent cursors. Previously inspected article URLs are not repeatedly fetched for every related term in the same batch. Known continuation/deadline limits are reported as incomplete.
6. Readable cards use Published, Statement, Source and Link to Source. Publisher prose/unavailable text is separated and not counted as a statement. Exact normalized duplicate spans retain additional citations. Joint words and news-reported words have distinct labels; original social links do not imply the post was accessed.
7. Data Sources no longer displays a list of past searches inline. Its History button opens a separate browser-local page with two main navigation links and a clear return path.
8. Portrait retrieval now prefers named House Clerk profiles, with exact-identity Congress/Bioguide and constrained official biography fallbacks. The all-member audit and initial four repairs are documented individually in [PORTRAIT-AUDIT.md](PORTRAIT-AUDIT.md).

## Actual browser interactions

Tested in development and clean production builds, including final release at http://localhost:3504. Searches retrieved live public publications into a separate verification database; no fabricated product records or hardcoded member results were inserted.

| Workflow | Observed result |
| --- | --- |
| Alex Padilla → Iran, October 21–November 21, 2026 | Three readable publications, newest first: November 19, November 18 and November 4. |
| Discovery beyond the initial feed | Compared the three Padilla result URLs with the 12 recent-feed URLs in the browser. The November 4 publication was additional. |
| Christopher Murphy → Iran, same month | One readable October 29 publication with attributed interview/event excerpts. |
| Thomas Massie → Iran, same month | One readable November 9 House publication with two matching attributed quotation spans. Generic query-based archive discovery repaired the initial miss. |
| Murphy recent communications | November 6 hospital-discharge publication displayed all three Murphy paragraphs. The doctor's paragraph was excluded. After the staff-ownership fix, the November 1 staff update was absent from readable member results. |
| Citations | Opened Padilla's November 19 publication, Massie's November 9 publication, Murphy's October 29 interview/event excerpts, and his November 6 discharge publication. Displayed spans, named speaker and publication dates matched the accessed pages. |
| Date boundaries | A browser search restricted to November 4 returned the Padilla November 4 statement. Reversed date ranges displayed validation and disabled submission. Exact month endpoint/midnight behavior was additionally checked in request-pipeline fixtures. |
| Empty/uncommon search | Massie → zygomorphic zeppelins returned zero with an explicit incomplete-search message, not a finding that no statements exist. |
| Blocked source | Alsobrooks recent-office retrieval returned no readable statements; Data Sources exposed HTTP 403, failed retrieval and no invented successful check. |
| Partial retrieval | Successful official statements remained visible with missing-provider/deadline warnings. Retry and continuation were exercised during development; final month searches remained partial because the web index was unconfigured. |
| Local server interruption | A temporary test-server interruption showed a fetch error and Retry retrieval, without invented empty success. Restarting the foreground test server allowed the workflow to recover. |
| Data Sources / History | Only Member Directory and Data Sources remain in main navigation. History opened separately, retained member/subject/date search entries and clicked primary citations, and returned to Data Sources. Operational source status remained outside the history list. |
| Portraits | Audited all 539 image endpoints/source mappings and visually screened every final portrait in nine labeled sheets. Browser rendering was sampled. All final images were available; initial missing Armstrong, Soto, Gottheimer and Cloud portraits were repaired. This is not independent facial authentication of all 539 people. |

Independently discovered examples were researched before repair testing, rather than seeded into the application. The cited office publications are real accessed sources:

- https://www.padilla.senate.gov/newsroom/press-releases/watch-padilla-highlights-historic-2026-midterm-elections-demands-stronger-voter-safeguards-to-protect-democracy/
- https://www.padilla.senate.gov/newsroom/press-releases/padilla-statement-on-2026-midterm-elections/
- https://massie.house.gov/news/documentsingle.aspx?DocumentID=395863
- https://www.murphy.senate.gov/newsroom/press-releases/murphy-details-codel-to-saudi-arabia-qatar-to-reporters-experts-foreign-dignitaries
- https://www.murphy.senate.gov/newsroom/press-releases/murphy-statement-on-discharge-from-hospital

Publication dates were not treated as speaking dates. Office-published excerpts can themselves contain ellipses or transcription errors; matching those words is not audio authentication or independent fact-checking.

## Separate adapter checks and automated tests

A live non-UI publisher extraction check fetched the accessible October 11 CBS Face the Nation transcript, retained 10,662 characters and found explicitly Murphy-labelled turns. This was **not** a successful automatic cross-site discovery test through the product, and it lies outside the tested one-month window. A dated article was accessed directly for adapter verification; no result was inserted to pretend the search found it.

The Brave request/authentication/date/pagination contract and unsupported-host protections were tested with clearly isolated synthetic network fixtures. No actual API key or paid provider request was used. Live search-provider behavior, index recall, quota and payment configuration remain untested.

51 automated tests passed, including real request-pipeline fixtures for WordPress and advertised HTML pagination, inclusive dates/cache separation, conservative speaker ownership, joint letters, transcript turns, deduplication, exclusion of unreadable text, bounded JSON and same-identity photo fallbacks. TypeScript checks, clean optimized build and Git whitespace checks passed. No dependencies were added in this iteration.

The image audit covered the 539 identities in the official directory's last successful refresh at November 21, 2026, 6:57 PM Eastern. A separate later fresh-roster comparison attempt timed out; it is not claimed as a second successful full roster comparison. The prior release's complete 100-Senate/439-House ID comparison remains historical evidence, not proof that an official roster has recorded every subsequent real-world change.

## Remaining blockers and limits

- Configure the server-only `BRAVE_SEARCH_API_KEY`, then test live indexed discovery, independently dated news/interviews and reported social evidence through the browser. The adapter and configuration reporting are implemented; this dependency remains unresolved. At research time the official Search plan listed $5/1,000 requests with $5 monthly credits; see https://api-dashboard.search.brave.com/app/plans?tab=normal for current terms. No AI key is required.
- Source restrictions, unsupported publishers, conservative attribution, publisher search quality, request deadlines and archive depth still produce omissions. No exhaustive coverage claim is justified. PDF/video extraction, comprehensive social-platform access and Congressional Record discovery are not enabled. Published excerpts are not independent audio verification.
- Every portrait has an official identity/source basis and was visually screened, but independent person-by-person facial authentication remains uncompleted. Armstrong's fallback is a wider biography portrait. The audit lists all individuals and does not elevate sampled browser checks into complete UI/identity verification.
- Public deployment, concurrency/load, backup restoration and a mobile/accessibility matrix were not tested. Production needs Node 24+, persistent SQLite/photo storage, HTTPS proxy, request/rate limits and backups. Search history is browser-local; server operational retrieval caches are separately retained.

No analytics, exports, saved-research UI or unrelated features were added. Existing research records and prior source archives remain preserved.

## Resumed verification — November 23, 2026

Inspected branch `feature/date-aware-evidence-search`, commit `677939d`, recent history and the working tree before editing. The sole pre-existing change was Next.js's generated `next-env.d.ts` reference to `.next-dev`; it was preserved and excluded from this commit. Port 3000 was still the old multi-tab app, port 3501 returned 404. Restarted the prior verified production build at 3504 and built the continuation repair separately for port 3505, without replacing older servers or stored research.

A further implementation gap was found: HTML archive/search pages could expose more article URLs than a batch's 24/36-candidate allowance. Excess candidates were omitted from the next batch even when pagination advanced. Continuation now carries those URLs, preserves unvisited cursors, and retries interrupted publisher search pages. Search-cache version was advanced so older incomplete batches do not hide the repair. No member-specific rules or publications were inserted. `.env.example` now makes the broader-discovery key dependency explicit at the top.

New isolated request-pipeline regression tests cover 25 archive candidates and 37 search candidates, retrieving every URL exactly once over two batches, plus an HTTP 503 search-page failure followed by successful continuation. All 53 tests passed. The optimized production build and its type checks passed.

Fresh live official-roster comparison completed at 2026-11-23 05:38 UTC: Senate 100, House 439; directory 539, zero duplicate IDs, zero missing IDs and zero extras. This supersedes the earlier timed-out comparison attempt. Rechecked all 539 current cached portrait files through the photo resolver: all available. This resumed check used still-valid image caches; it was not 539 fresh remote downloads or a repeat independent facial audit. The prior complete source mapping and nine-sheet visual screening remain documented in [PORTRAIT-AUDIT.md](PORTRAIT-AUDIT.md); independent face authentication remains uncompleted.

Resumed actual browser tests on the restored production build used October 23–November 23, 2026:

- Padilla → Iran: three readable publications (November 19, November 18, November 4), newest first. Comparing source URLs to the initial 12-item feed again confirmed November 4 was additional. Opened the November 19 original and matched displayed text and date to publisher content.
- Massie → Iran: one November 9 publication. Opened its supporting publication and checked the two displayed quotations, explicit speaker attribution and date.
- Murphy → Iran: one October 29 office-published interview/event excerpt. Opened the original; both displayed spans matched the publisher, whose introduction identifies Murphy and the interviewer. Publication date was retained without inventing a speaking time.
- Murphy recent feed: November 6 discharge statement retained three member paragraphs. Doctor quotation was excluded.
- Padilla → Iran restricted to November 4: exactly the November 4 publication. Reversed date inputs disabled submission while retaining the previously applied result range.
- Massie → zygomorphic zeppelins: zero readable results with an incomplete-search caveat, not an assertion that no statements exist.
- Alsobrooks recent feed: failed retrieval, no readable statements; expanded Data Sources check showed HTTP 403 and no successful check. Access restrictions were not bypassed.
- Data Sources → History → Back to Data Sources worked; recent member/date searches, failures and clicked original links appeared on the separate browser-local History page. Only the two existing main navigation entries remained.

The patched production build at port 3505 was also exercised for Massie → Iran with the same date range, followed by Load more from sources. Successful statement text remained visible during continuation. The full candidate-overflow counts above were verified by isolated request-pipeline tests, not inferred from the browser or injected into product records.

No Brave key was present in the environment or project environment files. No AI credential is required. Live broader indexed news/interview/social evidence discovery remains unverified and blocked on operator configuration of `BRAVE_SEARCH_API_KEY`; billing/quotas are controlled by that provider. No subscription or purchase was made. The tested official-source cases and continuation repair do not establish complete source coverage or public-product readiness.

The continuation browser test exposed one additional labeling defect: History recorded only the new batch's count (zero) although the feed correctly retained one readable publication. New History entries now record the cumulative feed count and identify continuation batches; supporting coverage labels its count as batch-specific. Historical entries are preserved rather than rewritten. Rebuilt and tested the final production release at http://localhost:3506: Massie → Iran → Load more retained one statement, and History displayed “1 readable publications retained through continuation batch 2.” The separate return link worked. The final 53-test run and optimized build passed after this UI correction. The generated `next-env.d.ts` was restored to its initial `.next-dev` working-change value and is intentionally not included in the commit.
