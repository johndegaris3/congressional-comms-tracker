# Local startup and portrait repair verification

Candidate based on main 103c54b. No discovery/extraction logic, source allowlist or visual redesign changed.

- GitHub HTTPS clone was attempted and failed because the testing terminal has no GitHub credentials. The actual GitHub download remains unverified.
- An isolated local clone with the candidate source changes was created in a new directory. No database, member-detail cache or photo cache was copied. The existing operator API key was configured privately per the README; Brave stayed empty.
- README commands `npm ci` and `npm run dev -- --port 3511` succeeded. Installation reported zero vulnerabilities; development became ready in 4.8 seconds. No EMFILE watcher errors appeared in this candidate run.
- Browser observed the first-load explanation. The initial directory API returned successfully after approximately 26 seconds, then 25 ms on a later cached request.
- Actual browser interaction on both http://127.0.0.1:3511 and http://localhost:3511 selected Alex Padilla and searched oil without dates. Both displayed 19 readable publications and 19 supporting links, newest publication date first. The localhost repetition used the newly created search cache; the first request was live, not seeded data.
- Opened the newest original publication, “Padilla Statement on Vote Against Permitting Bill,” on the official office website. Confirmed November 19, 2026 publication date and that the displayed paragraph about Tribal sovereignty and offshore oil/gas drilling belongs to Padilla's attributed statement. Only this citation was manually compared; not every result was independently reviewed.
- Padilla's browser image completed with nonzero natural width. Photo endpoints for Padilla, Schiff, Wagner and Mejia returned HTTP 200, image/jpeg, nonempty valid image bytes in the fresh candidate installation.
- Corrected the portrait-audit metadata key and ran availability/signature/duplicate-hash checks for all 539 current members in the existing application database: 539 available, zero unavailable. This audit reuses valid cache entries; it is not 539 new network downloads or independent visual authentication. The API portrait and named official-source fallbacks remain unchanged.
- Regression suite: 58 passing tests; TypeScript check passed. Origin tests reject other ports, schemes, domains and malformed origins, and preserve exact PUBLIC_ORIGIN enforcement.

Remaining limits: Brave is unconfigured, so broader indexed discovery is inactive. The UI explicitly labels the oil search incomplete and separates 13 additional publications without verified statement text. Extraction and attribution remain incomplete. Neutral photo fallback is implemented for network/image failures; no artificial photo failure was injected into the live browser session.
