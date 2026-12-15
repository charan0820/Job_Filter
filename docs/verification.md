# Job Lens verification

## UX and accessibility checkpoint · December 15, 2026

Run the build, unit tests and lint before the browser suites. Use disposable Chrome profiles. The UX suite checks onboarding, section switching, the actions menu, keyboard navigation, theme persistence and undo. The safety suite exercises the panel page against an active fixture, including clearing stale results when switching tabs. The notifications suite grants permission only in its temporary manifest and checks Chrome’s notification registry.

The accessibility suite uses local axe-core rules, Chromium accessibility snapshots, keyboard focus restoration, forced colors and 640px and 320px reflow checks. It covers the popup, panel, setup, profile, sample worksheet, Upcoming, Jobs, application details, board and settings. Passing those checks does not establish complete WCAG conformance.

Live checks verified screening and repeat saves on Internshala and Unstop. Indeed India, Indeed US and Naukri returned HTTP 403. LinkedIn returned HTTP 429 on the job detail page. All five boards have repeatable local fixtures.

### Remaining desktop verification

- With Narrator and NVDA, follow onboarding, open a match, change a stage, undo it and return to the originating control. Confirm spoken labels, section changes, safety findings and errors.
- Check Chrome’s native side panel at multiple widths, including a job change while the previous evidence is expanded. Verify Save follows the visible title.
- At native 200% and 400% zoom, confirm controls remain reachable and the comparison table scrolls independently.
- Opt in to notifications, check the Windows banner and open Upcoming from it. Disable notifications and verify no further banner is shown.

## Board verification checkpoint · December 2026

| Check | Observed outcome |
| --- | --- |
| Indeed US | Two live results, Data Analyst and Operations Data Analyst, switched in the same panel. Both matched the configured title, saved, and recognized a repeat save. The reader now waits for the selected job key when the results page renders details before updating its URL. |
| Indeed India | A live Data Analyst record passed the link, title and saved-verdict checks. On December 13, the Job Lens popup displayed the exact heading **Data Analyst Associate** on the MHTECHIN posting (`fc5519dcbb6cd6b0`), whose description repeats the job title. This live check read the capture without saving a second opportunity. Both regional fixtures cover the repair. |
| Unstop, Naukri and Internshala | Sampled live postings exercised role screening and duplicate saves. The verifier looks up the stored record by the original posting URL, checks the title and verdict, and checks any captured employer and location against visible page text. Some fields were absent, including structured location on the sampled Unstop records. |
| LinkedIn | On December 13, saving signed-in posting `4471319619` produced one Hitachi search result in Opportunities. The title **Python Backend Engineer**, employer **Hitachi Solutions India Pvt Ltd**, location **Pune Division, Maharashtra, India** and original link matched LinkedIn. The saved verdict matched the toolbar’s **Needs verification** because the assignment city was unclear. After the reader update, saving the live match again filled **Full-time** on the original record. A fresh Opportunities search showed one Hitachi result among 166 records, with the same verdict and original URL. |
| Permission removal | Disposable Chrome retained test grants after reloading the production manifest. Removing actual optional permissions cleared toolbar badges and rejected stale saves on LinkedIn, Unstop, Naukri, Internshala and both Indeed origins. Removing the Remote OK and Lever grants unregistered their readers and blocked re-enabling discovery without access. Native prompt interaction remains a separate manual check. |

Run `npm run build`, then `npm run test:remote` for deterministic checks or `npm run test:live-boards -- --indeed-us-only --headed` for a live US sample. Live tests use disposable profiles and can encounter board sign-in requirements or rate limits.

## Résumé profile extraction

The Chrome fixture checks degree, branch, graduation year, CGPA and experience suggestions from a generated PDF, a compressed Word document and a text file. The pasted-text flow edits CGPA before acceptance, saves the five values and one skill, and verifies that filter priorities remain unchanged. Storage checks exclude the raw résumé marker, work history excerpt and rejected skill. Unit tests cover overlapping work periods, gaps, ongoing roles, unsupported grading scales, competing qualifications and explicit totals. The fixtures do not measure accuracy on arbitrary layouts or scanned pages.

## Remote OK discovery

The live check compared the first 100 public posting IDs with dashboard rows in a disposable Chrome profile. All 100 appeared after the adapter began reading structured titles directly. This measures ID coverage for one response. It does not establish verdict accuracy or future availability. The separate manual preview check opened the feed through the toolbar and saved one linked posting.

The deterministic browser fixture substitutes feed host grants in a temporary copy of the extension to exercise the enable switch, filtered URLs, updates, tracking retention, unrelated pages and disable. The production manifest keeps all hosts optional. Prompt approval and revocation through Chrome settings still need hands-on testing.

## Lever discovery

In the expanded live check, the two one-time Paytm pages returned 100 and 89 posting links. Every link appeared in Opportunities. The automated discovery routes remain limited to the eight other boards. The Indeed and Unstop checks used synthetic clipboard HTML in Chrome. They verified canonical links, company and location extraction, and a pair of separately saved Indeed postings under Possible reposts. These checks do not establish live clipboard coverage on all site layouts.

The eight-board browser run matched 253 original URLs from the public responses, covering 63 Meesho, 8 Fam, 11 CRED, 9 Wayground, 41 Hevo Data, 25 Merkle Science, 59 Weekday and 37 Drivetrain postings. These counts change over time. The test checks URL coverage without verifying every eligibility decision.

The production toolbar test used a synthetic Hevo Data response. An internship-only check imported the intern and skipped the sales manager without retaining site access. A separate pasted LinkedIn entry with the same employer and title and an alternate city spelling appeared alongside the first record under Possible duplicates. The test opened the comparison and reset the filters. Other fixture tests cover repeated visits, application link validation and internship titles paired with full-time hours.

## Opportunities pilot verification

The integrated extension passed 114 unit and fixture tests, lint, strict TypeScript, the Vite production build, the existing manual-workflow browser suite and the Opportunities browser suite. The local careers fixture displayed two initial postings. Both produced distinct dashboard rows. Visiting a detail page enriched the corresponding card and changed its verdict. A dynamically appended result appeared after a same-document navigation.

The pilot browser suite exercised rank and verdict filtering, separate temporary and saved worksheet corrections, conflicting edits from two worksheets, status and closure, profile removal, individual deletion, service-worker interruption, browser restart, clear-all and a dashboard storage-read failure. The test observed no extension-initiated discovery HTTP requests. The production manifest starts without granted pilot access. The positive automated discovery run pregrants the loopback host in a disposable copy because headless Chrome cannot operate the native permission prompt.

Live-site accuracy, native permission prompt approval and revocation through Chrome settings remain manual checks. Before enabling a live adapter, record the authorized origin and routes, compare visible postings with saved records, and report misses, duplicates, wrongly associated fields and verdict differences. The earlier 20-posting manual benchmark does not establish live discovery coverage.

## Original milestone

Run on Windows with Node 24.14.0 and npm 11.9.0. The original Milestone 1 integration target was Playwright Chrome for Testing 159.0.8154.6 in a disposable headless profile. That original run used synthetic listings in an isolated profile.

| Check | Observed result |
| --- | --- |
| Strict TypeScript | Passed using npm run typecheck and the production build. |
| Production package | Vite built both extension pages and packaged the manifest, local artwork and shared assets in dist. |
| Lint | ESLint passed. |
| Automated unit and fixture tests | 56 passed across four files. Covers mandatory verdict fixtures, extraction, profile validation, evidence attribution, conflicting claims and punctuation-sensitive terms. |
| Packaged extension integration | npm run test:browser passed against loopback synthetic listing pages using the real toolbar action. |
| Dependency inspection | npm reported zero known vulnerabilities at dependency installation. npm ls --omit=dev --depth=0 reported an empty production dependency tree. |
| Runtime source inspection | No matches for remote request APIs, HTML insertion sinks, eval, console calls, synced storage or web localStorage in the extension source and public files. |
| Local matcher timing | On a 4,465-character synthetic description and the reference profile, 100 warm Node evaluations took approximately 0.28 ms median and 0.38 ms at the 95th percentile. This measures only the pure matcher, excluding capture and rendering. |

## Browser checks exercised

- Fresh storage, explicit demo profile setup, local résumé suggestions, acceptance and rejection, invalid résumé file type, successful save, cancel of unsaved edits, confirmed deletion and replacement of a malformed profile.
- Manual paste with literal markup, labelled-field review, evaluation, evidence expansion, refresh and reuse of the saved profile. The built-in sample was evaluated independently.
- Two distinct source tabs with separate toolbar-initiated captures. Each worksheet retained the correct employer and the first retained its correction while the second was evaluated.
- A source address changed before the worksheet could capture. The worksheet offered manual input.
- Keyboard disclosure, narrow 420px layout with 200% root text size, and absence of horizontal overflow on the tested results screen.
- Storage inspection showed only the explicitly saved profile, accepted skills and no raw résumé marker or rejected skill. Clearing the saved profile emptied storage. No external HTTP(S) requests originating in extension frames, page errors, or raw résumé marker in captured console output were observed during the tested flow.

## Remaining verification

The browser suite covers synthetic content in Chrome for Testing. Broader job-board coverage, changing same-URL applications, Chrome Stable variations, complex cross-origin frames, non-English terminology, Edge, Firefox, Safari and mobile remain unverified. Accessibility checks cover the listed interactions and layout. A full screen-reader, contrast and platform accessibility audit remains outstanding.

The matcher can miss novel wording, misinterpret scope or assign a conservative Unknown. The verified fixtures cannot establish real-world accuracy. The [20-listing benchmark](benchmarks/2026-12-08/README.md) records a first real-posting baseline, including the limits of indexed reference views and manual fallback. Keep cases where a human finds a false pass or false failure as regression fixtures.

## Résumé import update

The packaged extension browser suite also exercises an exported text PDF, compressed DOCX with a skill split across Word runs, UTF-8 TXT, and pasted text. It checks suggestions, rejection, empty storage before Save, and recovery from a textless PDF, unreadable Word file and oversized upload. The PDF and ZIP readers are now bundled runtime dependencies.

## Experience requirements update

All 80 unit and fixture tests passed. The packaged Chrome suite saved a 1.5-year profile, evaluated mandatory, preferred, skill-specific and 18-month statements, and opened each result's original excerpt. The legacy profile fixture verifies that the new criterion defaults to ignored. Build, strict type-check and lint passed.
