# Automatic discovery verification — November 21, 2026

## Preserved baseline

The earlier working edition remains at `7d07022` on `fix/reliable-congressional-data`. The overhaul is isolated on `feature/automatic-communications-discovery`. Main remains at `e25b2ec`; no merge was performed.

## Executed browser workflow

The application was launched from a fresh isolated SQLite database with no member records, no configured office mappings, and no administrator-token entry.

1. Opened the app. The official directories refreshed automatically and supplied 539 profiles. No manual import or upload was performed.
2. Searched **Aaron Bean**, the first member in the alphabetized directory. Selected his search result.
3. The application resolved his official office link from the House directory, discovered publication sources, and retrieved 10 real dated publications. The report showed 13 requests and the collection limits. Nothing was seeded into the result feed.
4. Applied keyword **digital asset**, subject **Economy & taxes**, and source **Press release** together. The feed narrowed to one matching publication.
5. Opened that publication's detail dialog. Verified its publisher-excerpt label, original URL, source publication timestamp, retrieval timestamp, and non-AI provenance description.
6. Clicked **Read original source**. The original office publication loaded in the browser. Its title, displayed June 9, 2026 date and introductory text matched the collected record. External-origin approval caused a lengthy browser wait; the page was ultimately inspected successfully.
7. Searched **Angela D. Alsobrooks**. Her official homepage returned HTTP 403. The application displayed zero retrieved records, the failed URL and HTTP status, and did not fabricate a substitute or claim that she had made no statements. No access-control workaround was attempted.
8. Returned to Aaron Bean. The app served the stored result with a visible cached-result label.
9. Searched **Adam B. Schiff**, without any office mapping. Automatic discovery retrieved 12 real publications in three requests using the generic discovery service.
10. Combined keyword **Medicaid**, subject **Health**, and source **Press release**. The Senate feed narrowed to one record. Inspected the retained navy sidebar/panel visual design and publisher-text labels.

No additional feature area was built after the central workflow test. Small final changes preserved selected coverage in the sidebar, kept filters during refresh, supported Enter for a unique search result, and added a name cross-check to House office matching. These passed the final TypeScript/test/build checks. The additional House matching check resolved 438 of 439 profiles in the captured full directory/roster pair, including the tested office; unmatched identities retain an unavailable office result rather than a guessed URL.

## Automated/build checks

- `npm test`: 19 passing tests. Includes persistence, foreign keys/deduplication, concurrency/lazy initialization, packaging routes, official roster fixtures, date precision, missing-date rejection, publisher-text labels, same-office discovery, House identity matching (including mismatched occupants), feed skipping, source restrictions and deterministic topic rules.
- `npm run typecheck`: passed.
- `npm run build`: passed; `/api/discover`, `/api/records` and the backward-compatible routes appear in the build manifest.
- `git diff --check`: passed.

Fixtures are confined to tests. Publisher excerpts in the running application came from live official sources, not the synthetic adapter fixtures.

## Limitations / not claimed

- This is a tested official-office discovery workflow, not guaranteed complete coverage of every office or everything a member has said. A successful current-member search does not guarantee that the office permits retrieval or uses a supported publication format.
- Social media, third-party reporting/interviews, committee material and Congressional Record speaker attribution are not searched in this slice.
- A maximum of 12 publications per retrieval, two news sections and a 45-second collection deadline bound discovery. There is no full backfill or unattended refresh scheduler.
- No AI summaries or extracted direct-member-quotation objects are generated. The visible text is labeled publisher excerpts; source staff narrative and multi-speaker quotes are not relabeled as the member's exact speech.
- Date filtering is covered by automated regression tests; date controls were not separately repeated in this overhaul's browser pass.
- CSV export was retained and extended with text type, but its download was not repeated during this overhaul's browser pass. The earlier branch's verified download is not claimed as a new browser test.
- Mobile layout, all office CMS templates, production multi-instance behavior and broad Internet-facing security were not tested.
- Automatic retrieval requires public-source network access. Missing credentials are not disguised by demo results; broader search/platform adapters would require additional operator services and credentials.
