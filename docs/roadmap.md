# Job Lens development order

Work through the phases in order. Keep the extension local-first, show evidence for decisions and retain manual screening at each step. Fix regressions and security issues as they arise.

## 1. Real-world job discovery and platform integrations · In progress

The goal is to open a supported source and find reviewed jobs in Opportunities with original posting links, without pasting each job.

- [x] Save the current toolbar match with its evidence and original posting URL on LinkedIn, Indeed, Naukri, Internshala and Unstop. Detect repeat saves and reject a stale popup selection.
- [x] Local pilot for dynamic lists, page navigation and detail enrichment.
- [x] User-initiated bulk import for copied LinkedIn, Naukri and Internshala cards.
- [x] Immediate profile screening for a highlighted LinkedIn or Internshala job, and automatic batch verdicts when pasting copied listings. Verified with synthetic Chrome fixtures.
- [x] Remote OK public feed, tag filters, optional automatic discovery on visible visits, stable listing IDs and local evaluation.
- [ ] Prioritize LinkedIn, Naukri and Internshala. Check documented integration options, supported exports and partner access for each. Record limits and test representative real clipboard formats where automatic access is unavailable.
- [x] Add India-focused Lever feeds for Meesho, Fam and CRED with one-time checks and optional automatic discovery.
- [x] Expand to five more employer boards and add internship-only imports and filtering.
- [x] Flag possible cross-site duplicates for comparison while retaining each record and application history.
- [x] Evaluate Indeed and Unstop access options, support pasted cards and recognize reposts with title variations and matching descriptions.
- [x] Add two one-time Paytm feed pages without expanding automatic access.
- [x] Verify permission revocation for all five job boards, including Indeed India and US, and for Remote OK and Lever in disposable Chrome.
- [x] Verify live Indeed US results-panel switching, role verdicts, saves and duplicate detection.
- [x] Recheck the repeated title on Indeed India and compare a saved record with its signed-in LinkedIn posting. See [verification results](verification.md).
- [x] Capture the signed-in LinkedIn employment label and verify that saving again fills the missing field on the existing Hitachi match.
- [ ] Extend field and verdict checks to more live postings.

Only read pages the user opens. Keep each live source opt-in, avoid background crawling, and never bypass login or site restrictions. A working public feed does not establish integration with another board.

### Current access findings

| Source | Available workflow | Next check |
| --- | --- | --- |
| Remote OK | [Public feed](https://www.remoteok.com/faq) with optional tag filters and a link to every original posting | Recheck field accuracy across different tags |
| Lever | [Public postings](https://github.com/lever/postings-api) for eight employer boards | Benchmark eligibility accuracy on a sample of internships |
| Paytm | Two manually opened Lever pages with one-time checks | Check page overlap as listings change |
| Indeed | Opt-in screening of open job details on India and US origins, plus copied cards with job keys. The [developer agreement](https://docs.indeed.com/legal-terms/developer-agreement) limits API use to approved integrations | Verify partner access for feed-based discovery |
| Unstop | Opt-in screening and saving for open jobs and internships, plus copied cards. Public API access for this use remains unverified | Validate more clipboard formats and check for documented feed access |
| LinkedIn | Opt-in toolbar screening of the open job detail panel. Highlight and paste workflows also available. [LinkedIn’s extension rules](https://www.linkedin.com/help/linkedin/answer/a1341387) prohibit automated scraping | Investigate authorized exports or partner access |
| Internshala | Opt-in toolbar screening of open job and internship detail pages, with highlight and paste workflows | Test real clipboard samples and verify supported data access for discovery |
| Naukri | Opt-in screening on open job detail pages and user-pasted listings | Test actual clipboard samples and verify supported data access before adding a live collector |

## 2. Résumé intelligence · Complete

- [x] Local PDF, DOCX, TXT and pasted-text suggestions for skills, degrees, branch, graduation year, CGPA and professional experience.
- [x] Show supporting excerpts, handle overlapping work periods and require acceptance before saving. Preserve filter priorities.
- [x] Review separately headed projects, internships, certifications and professional experience with original résumé excerpts.
- [x] Separate labeled internships from professional roles under a shared Experience heading and exclude internship periods from the dated estimate.
- [x] Compare up to five résumés locally against one job, show missing skill mentions and rank versions by required, preferred and other skills.

## 3. Eligibility requirements · Complete

- [x] Check explicit single-skill minimums, country-specific work authorization, sponsorship and certifications.
- [x] Compare academic percentage cutoffs and education gap limits.
- [x] Check notice periods, shift availability and relocation preferences.
- [x] Compare service bonds and minimum service commitments with a maximum in months. Show the evidence and flag ambiguous terms for verification.

## 4. Job safety · Implemented

- [x] Check fees, deposits, repayment terms, sensitive requests, compensation claims and link destinations locally.
- [x] Show evidence separately from eligibility, prioritize urgent toolbar warnings and filter saved jobs by severity.
- [x] Confirm flagged navigation inside Job Lens and test link changes across all five board fixtures.

## 5. Ranking and comparison · Implemented

- [x] Remember Balanced, Skills, Pay or Location & work mode and explain each rank within mandatory eligibility tiers.
- [x] Compare lower bounds from structured data and supported text while keeping currencies separate.
- [x] Compare two to four jobs in selection order with differences first, evidence, verification questions and safety warnings.
- [x] Hide closed opportunities by default and keep scheduled follow-ups accessible.

## 6. Application management · Implemented

- [x] Track application dates, stage changes and history in the list and on a board with drag-and-drop and keyboard stage controls.
- [x] Schedule multiple interview rounds with time zones, preparation, feedback and outcomes.
- [x] Show upcoming deadlines, follow-ups and interviews with customizable reminders and opt-in desktop alerts.
- [x] Bulk edit, archive, restore, undo reversible batches and confirm permanent deletion.
- [x] Export password-protected or plain backups and preview conflicts before merging locally.

## 7. Interface and accessibility · Implemented, manual checks pending

- [x] Offer guided setup, profile groups, system themes and compact toolbar controls.
- [x] Follow active matches in an optional panel and keep the job list and application details together.
- [x] Start with Upcoming, expose search and keyboard actions, and support reversible stage and follow-up edits.
- [x] Add automated accessibility, focus, reflow and notification coverage.
- [ ] Verify spoken output with Narrator and NVDA, Windows banner delivery and native Chrome zoom on a desktop.

## Remaining phases

8. **Reliability and security** — broaden the benchmark to 100+ listings, test large collections, audit permissions, dependencies and hostile inputs.
9. **Release** — prepare privacy disclosures, Chrome Web Store packaging, screenshots and update checks. Assess other browsers separately.
