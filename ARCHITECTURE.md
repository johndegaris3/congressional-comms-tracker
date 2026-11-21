# Automatic communications discovery — architecture

## Reuse and changes

| Area | Decision |
| --- | --- |
| Next.js 14 App Router, TypeScript, Tailwind, navy sidebar and panel design | Retained |
| Member cards/profiles and chronological feed | Retained, with automatic retrieval and citations inside each feed card |
| Directory filters and subject/date search | Focused two-tab interface; export endpoint retained only for compatibility |
| SQLite members/statements, foreign keys, source-URL deduplication | Retained; metadata stores directory freshness and per-member coverage |
| Manual statement validation and protected writes | Backend retained for compatibility; manual-entry UI deferred |
| Administrator-driven roster/source setup | Removed from the user workflow |
| Directory initialization | Automatic refresh of official House/Senate directories, cached for 24 hours |
| Office source discovery | Official directory → office homepage → advertised API/feed/news links, without per-office mappings |
| Collection | On-demand server-side retrieval when a member is selected; bounded work, persisted records and coverage report |
| Text presentation | Publisher excerpts explicitly separated from exact quotations, AI summaries and legacy/manual text |

## Workflow

1. The browser calls `GET /api/records`. `ensureDirectory()` refreshes official Senate and House XML rosters and the House office-link directory if stale. House links are matched by state and district with a name cross-check to avoid attributing a successor office to an older roster identity; domains are never guessed. Failures preserve existing data and identify partial/stale coverage.
2. The user searches the automatically loaded directory by name/state/chamber and selects a profile. There is no prerequisite import, upload, administrator token or source configuration.
3. `POST /api/discover` accepts a valid member ID, an optional subject query (120 characters maximum) and an optional refresh flag. It resolves the stored official office URL itself; client-provided source URLs are not accepted.
4. Discovery inspects the office homepage. Supported WordPress types are discovered from its public API; RSS/Atom links are taken from advertised metadata. If needed, linked news sections and article pages are retrieved. Same-office links and validated official hosts constrain the crawl.
5. Titles, source URLs, publisher excerpts, publication dates, retrieval timestamps and text type are persisted. Missing reliable dates/titles result in skipped records. No placeholder statements are inserted.
6. The response includes the member's stored records and a coverage report with every attempted source, successes, failures, skipped count, last-check time, cache status and explicit scope limits.
7. Existing feed controls filter records; each citation opens the original official publication in a separate tab.

## External dependencies and credentials

| Service/data source | Requirement |
| --- | --- |
| Senate XML roster | Public HTTPS, no key: https://www.senate.gov/general/contact_information/senators_cfm.xml |
| House Clerk XML roster | Public HTTPS, no key: https://clerk.house.gov/xml/lists/MemberData.xml |
| House office-link directory | Public HTTPS, no key: https://www.house.gov/representatives |
| Selected office's public API/feed/news pages | Public HTTPS, no key for the implemented adapters; availability and publication structure vary |
| SQLite | Node.js 24+, durable writable disk; no hosted database credentials |
| Congress.gov API | Optional legacy adapter only; requires CONGRESS_API_KEY; not required by the new workflow |
| AI/model API | Not used. No model credentials required; no AI summaries are generated |
| General web search / social-media APIs | Not integrated. Operator-side search-provider/platform credentials would be needed for dependable broader coverage and licensed access; these are not end-user office settings |
| ADMIN_TOKEN | Optional advanced manual writes only; not required for search/discovery |

## Limits and reliability

- Current-member directory search is general; successful retrieval for every office is not guaranteed. HTTP 403, offline sites, unsupported templates, JavaScript-only pages and missing dates are shown honestly. No bot/access controls are bypassed.
- Only official office publications are searched. Interviews elsewhere, social posts, committee publications and Congressional Record speaker attribution are not covered in this slice.
- For recent collection: up to 12 publications, two linked news sections, three concurrent article reads, three active member collections per process, 45-second collection deadline and 10-second request timeouts. This is not an exhaustive archive or full backfill.
- A 15-minute per-member cache and in-flight request deduplication avoid repeated collection. Refresh is explicit and rate-limited. A result count reflects collected records, not total public activity.
- Responses are capped while streaming; redirects are bounded and constrained to the same office domain (www/non-www normalization allowed). Original citations and publication precision are preserved.
- Date-only and timezone-less dates are shown without invented publication times. Topic categories use disclosed keyword rules, not AI inference.
- Publisher excerpts are extracted text with whitespace normalized and bounded length; subject API excerpts can start near a matched term. They may contain staff narrative and quotations of multiple people, so the app never presents them as verified quotations spoken by the selected member.
- Direct-quotation and AI-summary text types have separate display labels; this implementation does not generate either type. Legacy records remain explicitly labeled.
- Multi-instance/public deployments need durable shared storage/queues, stronger abuse limits and an access gateway. Existing Next.js 14 requirements were retained; review framework support/security before public deployment.

## Two-tab iteration

`app/page.tsx` preserves the navy sidebar, white panels, serif headings, headshots and inline coverage details while focusing on directory/profile and source transparency. Overview, Analytics, separate Communications, imports and exports are absent from navigation.

`lib/member-metadata.ts` enriches official roster identities with House Clerk assignments and Senate committee/leadership and House leadership pages. Names/office domains must match published identities; roles are never guessed. `directory:currentIds` controls current-directory visibility without deleting historical research. Source-enrichment failures are independent of healthy roster loading.

`lib/subject-search.ts` performs query-specific retrieval instead of filtering the existing handful of records. WordPress public types are discovered, then searched with the publisher’s API; otherwise the app uses an advertised same-office GET search form and retrieves dated communication candidates. Publication URLs are restricted to official office domains. Search caching/inflight concurrency and a 45-second deadline limit request load. The bounded, rule-based expansion vocabulary is disclosed in coverage. No AI service is configured or invoked. Whole-word relevance avoids substring matches such as oil/turmoil.

Search results are stored with source provenance but returned as a query-specific set. Date filters operate on that set. Every result retains an original link within its member feed. Automatic content always uses publisher-excerpt labeling, never the verified-quotation or AI-summary labels. Legacy backend endpoints remain compatible; their original UI has been deferred.
