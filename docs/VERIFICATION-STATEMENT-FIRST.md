# Statement-first release verification

Tested November 21, 2026. Feature branch: `feature/statement-first-reliability`.
The previous version is preserved at `feature/two-tab-subject-search` / `42da143`.
No merge to main and no public deployment were performed.

## Changes and causes

- Headlines and short excerpts were insufficient evidence of a member's own words. Retrieval now retains article bodies and contiguous evidence spans with explicit publisher attribution. Individual words, co-authored statements/letters and publisher descriptions have separate labels. Another speaker's quotation and a letter addressed to a member cannot become that member's quotation. No AI summaries or fabricated records are generated.
- Subject expansion and stemming introduced irrelevant House/housing and broad energy/oil matches. Whole-word body checks and narrow disclosed related terms replace those matches. Search examines material beyond the recent feed.
- Archive retrieval stopped too soon or requested invalid later pages for exhausted related terms. Each publisher endpoint/term now keeps an independent continuation cursor. Load more retains earlier successful results; bounded transient timeout retries help intermittent failures.
- Office-only retrieval stranded blocked members. Assigned committees are resolved from official directories, ranked by subject and searched when office coverage is blocked or sparse. Committee results require subject relevance and evidence attributed to the member or a group including them.
- Some Congress.gov thumbnails are unavailable. A server-side, bounded JPEG fallback uses the same Bioguide identity at the canonical Bioguide portrait URL. Both failures produce labeled initials. No substituted portraits.
- Vice Chairman suffixes were being included in committee names; role normalization is corrected. Official HTTP office links are upgraded to the same HTTPS host. Name search handles initials, punctuation, diacritics and common first-name variants.
- Profile cards emphasize statements, dates and citations. Technical source checks remain in Data Sources. Only Member Directory and Data Sources are in navigation.
- Next.js was upgraded from 14.2.35 to patched 15.5.29 after dependency advisories were identified. React 18, TypeScript and Tailwind remain. Separate development/release output prevents a build collision observed during verification.

## Full roster comparison (not a photo audit)

Compared every app member's Bioguide ID with IDs extracted directly from the official Senate XML and House Clerk MemberData XML retrieved during this session. Final production API contained **539 unique identities: 100 Senate and 439 House**, including nonvoting delegates/resident commissioner. **Zero missing, extra or duplicate IDs** relative to those rosters; all 539 profile website URLs used HTTPS. House XML carried a November 3, 2026 publication date. Matching an official roster does not establish that its publisher has already recorded every real-world change.

Official inputs: https://www.senate.gov/general/contact_information/senators_cfm.xml and https://clerk.house.gov/xml/lists/MemberData.xml. Office links were enriched through https://www.house.gov/representatives. This was a complete identity comparison, not a manual verification of every name, assignment, photograph or link destination.

## Actual browser acceptance

Ran a clean production build with a fresh SQLite database at http://localhost:3401 after development checks. Used browser interactions, not direct API calls as a substitute for the workflow.

| Case | Observed production result |
| --- | --- |
| Senate + Democratic + Padilla name search | Correct Alex Padilla card/profile opened. |
| Alex Padilla → oil | 31 publications in the first subject batch; Load more increased the merged feed to 43. Existing results remained visible while retrieving. Dates were newest first. |
| Padilla publication-date range | November 19 through November 19, 2026 reduced the feed to one publication. |
| Padilla citation | Opened the permitting-bill publication. Displayed exact paragraph and November 19 publication date matched the office page; its introduction explicitly attributes the statement to Padilla. |
| Ann Wagner profile | 12 recent publications loaded. |
| Ann Wagner → housing | Six relevant publications, all outside the initial 12 URLs, ordered June 23, 2026 through March 6, 2013. The related terms include mortgage/homeownership. No unrelated House-only publication appeared in these six results. Not an exhaustive relevance audit. |
| Wagner citation | Opened June 23, 2026 housing legislation publication. Its statement introduction, displayed paragraph and publication date matched the app. Expanded publication metadata in the app; it is labeled publication metadata, not a speaking date. |
| Angela D. Alsobrooks office failure | Recent office retrieval failed. Data Sources exposed HTTP 403 without claiming a successful office check. |
| Alsobrooks → EPA | One committee publication survived the office failure, with partial-coverage status. Displayed text was labeled joint statement/letter, not an individual quotation. Opened the March 5, 2025 EPW source; date, co-author attribution and text matched. |
| Uncommon subject | Alsobrooks → quantum computing returned zero with partial-coverage warning. No absence-of-statements claim. |
| No-result query | Alsobrooks → zygomorphic zeppelins returned zero with the same coverage caveat. No fabricated fill. |
| Combined filters | Brian Schatz remained when name, Senate, Democratic, HI, Indian Affairs, committee leadership and congressional leadership were all combined. |
| Name variant | Chuck Schumer returned Charles E. Schumer. |
| Sample photo repairs | Hamadeh and Adelita Grijalva image elements loaded at 1000 and 500 pixels wide, respectively, through the official fallback. Padilla and Wagner portraits were visually checked in their profiles. Alan Armstrong showed labeled AA initials after photo retrieval failed. |
| Data Sources | Two-tab navigation preserved. Official roster links, retrieval scope, related terms, per-source outcomes and last successful checks were visible. Citations remained attached to each feed card. |

Supporting citations opened in browser:

- https://www.padilla.senate.gov/newsroom/press-releases/padilla-statement-on-vote-against-permitting-bill/
- https://wagner.house.gov/media-center/press-releases/wagner-votes-generational-housing-legislation
- https://www.epw.senate.gov/press/dem/whitehouse-alsobrooks-lead-epw-democrats-in-ripping-zeldin-s-scheme-to-cripple-the-epa/

A fresh Padilla recent-feed request failed during production testing, although the subject search succeeded. Development testing also observed partial timeouts, then successful retry and pagination. These are coverage limitations, not evidence that every office reliably responds on every attempt. The release displays those failures and preserves successful results.

## Automated and release checks

- 38 tests passed, zero failures. Includes attribution safety, joint letters, full-body extraction, whole-word relevance, multi-page request pipeline, same-identity photo fallback, committee selection, aliases, bounded request bodies, SQLite preservation and source validation. Synthetic test fixtures are isolated tests, not product records.
- TypeScript check and clean production build passed. Production server returned HTTP 200 and was then exercised in the browser.
- Full npm audit returned zero known vulnerabilities at verification time.
- Git whitespace check passed. No source credentials or test database is included in the source ZIP.

## Limits and public-use assessment

The tested core workflow is functional and suitable for a **small public pilot once hosting is configured**, with explicit coverage caveats. It is not a comprehensive congressional statement index or a load-tested production service.

No paid API, account or model key is required for the implemented official office/committee paths. Node.js 24+, a persistent writable SQLite/photo volume, HTTPS reverse proxy, sufficient request timeout, per-client rate limiting and backups are deployment requirements. These are documented in README; public hosting was not configured or purchased.

Not tested comprehensively: every office's archive and pagination, every portrait's visual identity, every website destination, every committee/leadership assignment, mobile/accessibility matrix, concurrent load, backup recovery or public deployment. No automated general-news, social-platform, Congressional Record, PDF or video-transcript discovery is enabled. Broader licensed search/platform access may involve credentials and fees. Conservative quote extraction can omit valid statements; publisher descriptions are clearly labeled when attribution cannot be established. Missing publication times remain unavailable; no speaking dates are inferred. Source restrictions are not bypassed.

Analytics, exports, history and saved-research UI remain deferred. Existing research records are preserved; the fresh verification databases are separate and excluded from Git/package output.
