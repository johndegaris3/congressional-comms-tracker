# Two-tab workflow verification

Verified using actual browser interaction with a local Next.js production build and live official sources. No runtime sample data was seeded. The database used for testing is isolated and excluded from the source package.

## Observed results

- A clean database automatically populated 539 official roster entries, including delegates. The sidebar contains only Member Directory and Data Sources. Several image requests fail; initials appear instead of fabricated headshots.
- Senate + Democratic + name tokens “Adam Schiff” found Adam B. Schiff. State CA and Environment and Public Works filters also combined successfully. Selecting Fisheries, Water, and Wildlife plus committee leadership matched Schiff. The congressional-leadership filter returned published Senate Democratic leadership entries.
- Schiff recent collection returned 12 publications. Energy search retrieved 48 distinct dated publications beyond those recent records; results were chronological. The search report disclosed energy/oil/electricity expansion and first-page/API limits. Iran was separately tested and returned 54 publications within its stated search scope.
- Schiff date filtering October 27, 2026 through October 27, 2026 retained one publication even though its API UTC timestamp falls on October 28. The October 27 EPA/methane original citation was opened in the browser; publisher attribution, calendar date, title and excerpt matched.
- House + Republican + Aaron Bean opened the correct profile. Recent collection returned 10 publications; energy search via the office’s public search form retrieved 11 dated publications. April 17, 2025 date filtering retained the marine-fuel publication. The original was opened and its attribution, date and excerpt matched.
- The nonsense subject `zzqxnonexistent87429` returned zero results and an explicit scope-limited empty message. A reversed date range produced validation feedback. Incompatible directory filters produced a clear empty directory.
- Angela Alsobrooks’s website returned HTTP 403. The app showed failed retrieval, zero results, failed source checks, no successful check timestamp and a retry button. Clicking retry performed a new attempt and honestly reported the continuing failure. Name token search worked despite the roster’s middle initial.
- Data Sources showed directory and leadership source URLs, status and last successful checks. Expanded communication checks showed actual publisher query URLs and successful/empty results. Reports remained available after a page reload.
- Returning to Schiff after a subject search produced the separate 12-publication recent feed; energy then used its own clearly labeled 48-publication cache. This prevents subject reports from overwriting recent-feed coverage.
- API-level checks separately confirmed invalid member IDs return HTTP 400 and cross-origin collection requests return HTTP 403.

## Fixes discovered during testing

Whole-word relevance excludes false oil matches inside “turmoil.” Publisher calendar dates now control displayed dates and date filtering where supplied, while original timestamps are retained. Recent and subject caches are separate; recent responses use their own collected record IDs. Failed/partial source retrieval can be explicitly retried.

## Automated validation

24 tests passed, TypeScript validation passed, and the final production build passed. Tests cover parsers, publication precision and calendar boundaries, office identity constraints, no default member/data seeding, concurrent SQLite initialization, keyword relevance and recent/subject cache isolation.

## Limits / untested

This is not an exhaustive census of every office integration or image. No full mobile-device interaction test was performed in this iteration. Social media, committee communications, Congressional Record and independent interviews are not integrated. AI summaries and semantic AI search are not enabled; concept expansion is rule-based and can include incidental keyword mentions (for example “Energy and Commerce Committee” in a health publication). Generic office-search results use first result pages and bounded article retrieval, not a full historical archive. Blocked websites remain blocked. Multi-server/public deployment, authentication, load testing and accessibility audits were not performed.
