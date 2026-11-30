# Editorial research interface

Branch: `feature/editorial-research-design`. Previous version preserved on `feature/date-aware-evidence-search` at `ec76e60`. Main was not merged.

## Visual direction

Warm paper, charcoal ink, muted forest green and a small typographic wordmark replace the navy sidebar and civic iconography. System sans-serif interface text pairs with Georgia headings and quotations, without external font services. The directory uses an editorial portrait grid with clear seat and party labels, neutral party markers, visible search and common filters, expandable committee/leadership filters, removable selections and a reset control. Portrait sources are unchanged.

Profiles separate identity, subject/date controls, retrieval status and the reading area. Publication dates, attributed words, evidence labels, publisher/type, original links and expandable context retain their meanings. Data Sources uses restrained sections; History shares the same header and typography on its existing separate route. Hover feedback is subtle, reduced-motion preferences are respected, and main controls have comfortable minimum heights.

## Scope preserved

No changes to `app/api`, `lib`, dependency manifests, database schema, retrieval, subject expansion, relevance, dates, extraction, deduplication, source integrations or statement attribution. Existing research records were not deleted or seeded. Browser navigation adds only presentation state: returning from a profile restores directory filters, expanded advanced controls, scroll position and member-card focus. Opening a profile focuses its heading. The skip link was exercised and moved keyboard focus to main content. The shared shell has a skip link and two main navigation entries.

The sole pre-existing working change, the generated `next-env.d.ts` reference, was preserved and excluded from the design commit. Build-generated TypeScript configuration changes were restored to the original configuration.

## Actual verification

Tested the final production build at http://localhost:3603 using browser interaction:

- Directory loaded 539 entries from the existing official-source roster, alphabetically. Show more expanded 60 cards to 120; reset returned to the initial limit.
- Name search, clear-name control, combined Senate/Democratic/California filters and committee membership filtering worked. Committee and congressional leadership filters combined with those selections produced the zero-match UI; removing selected chips recovered matching members. Advanced controls were opened with Enter.
- Padilla profile opened by keyboard. Back restored the selected chamber/party/state/committee, name search, expanded filter section, scroll position and focus on the selected card. Profile entry focused its heading.
- Padilla → Iran with November 4, 2026 as both date boundaries returned one readable publication. Reversed dates showed validation and disabled submission. The same subject/date request and partial-coverage warning remained functional on mobile.
- Opened the original November 4 Padilla publication from the feed. The displayed quotation and publication date matched the accessed source, whose introduction attributes the statement to Padilla. Evidence/context labels were retained. No missing speaking time was inferred.
- Thomas Massie was selected with House/Republican/name filters. His recent feed loaded ten readable publications with attribution and citations. Loading feedback was observed before results.
- Data Sources showed directory/portrait coverage, the missing web-index configuration and partial retrieval status. History opened separately, showed the search/date and opened-citation entries, and returned to Data Sources.
- Desktop layout reviewed at 1280 × 900; mobile at 390 × 844. Mobile directory, profile, Data Sources and History had no horizontal document overflow (375 CSS-pixel content/scroll width, with the scrollbar accounting for the remaining viewport width). Mobile native date controls and search were exercised. Desktop/mobile screenshots accompany the downloadable source archive.

53 existing automated tests passed. TypeScript checks passed using the restored project configuration. Optimized production compilation, page generation and build-time type checks passed. The local dev server hit an existing machine file-watcher limit and returned 404; it was stopped, and browser testing used an isolated production build. Initial stale generated route types required isolating the active build's generated types for that build; temporary configuration changes were subsequently restored and the original typecheck passed.

Measured main palette contrast ratios: ink on paper 13.32:1, secondary text on paper 5.06:1, accent text on the pale green surface 6.16:1, and button text on accent 7.26:1. This is a palette check and sampled keyboard/responsive verification, not a full screen-reader, accessibility, browser/device or load audit. Transport-error and blocked-source states retain their existing rendering paths but were not deliberately re-triggered in this design iteration. The zero-member state and partial-search state were actually exercised.

## Unchanged limitations

The redesign introduces no credentials or services. Broad indexed discovery still depends on the server-only `BRAVE_SEARCH_API_KEY`, which remains unconfigured. Official-source coverage is partial, not exhaustive. This iteration does not claim to repair or verify broader news/social discovery, re-audit all portraits, or make the underlying product complete.
