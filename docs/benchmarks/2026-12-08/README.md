# Job Lens benchmark · 8 December 2026

At baseline `06b64ea`, **10 of 20 final verdicts matched the reference**. Evaluating the same matcher with manually normalized fields and short source excerpts raised agreement to **15 of 20**. Zero hard false passes occurred, but only 14 of 45 reference passes survived the full workflow. A conservative Unknown frequently concealed an actual match or a known incompatibility.

## Method

Twenty individually selected public postings, four each from LinkedIn Jobs, Indeed, Unstop, Wellfound and direct employer postings on Lever or SmartRecruiters. Wellfound substituted for inaccessible Naukri. Unstop supplied the internship cohort. This purposive English-language sample includes closed postings and measures disclosure interpretation. It does not measure the availability of current vacancies.

Reference labels, source URLs, profile assignments and criteria order were fixed before predictions. One reviewer labelled the role, assigned location, work arrangement, employment type, pay and experience where disclosed and relevant. No employer or second annotator verified the labels. P/F/U encode pass, fail and unknown. For mixed specializations without a guaranteed assignment, target fit is unknown. A generic numerical minimum above the candidate total can fail independently of another, skill-specific minimum. Location accepts the expressly listed job city; remote mode alone does not supply a city.

- **H**, Hyderabad internship seeker. Mandatory criteria in order are target role, exclusion clearance, location and confirmed pay. Reference roles are backend, full-stack and applied ML, with sales and marketing excluded.
- **B**, Bengaluru on-site candidate. Mandatory criteria are location (Bengaluru or Bangalore), on-site work, full-time employment and experience (1.5 years).
- **R**, remote candidate. Mandatory criteria are remote work and experience (5 years); the third letter measures a full-time **preference**. No country-eligibility criterion was configured.

The baseline production build ran in disposable Chrome. Each hand-selected URL was opened directly without link discovery, account login or applications. Eight pages produced a toolbar worksheet. Six returned HTTP errors (four 403s, one 404, one 429); six other attempts offered manual paste. No restricted page was retried to defeat an access control. For ten fallback cases we pasted the title, employer and role-specific passages from the public reference view; for two we used shorter excerpts. These paste inputs include case-specific formatting and are not measurements of automatic extraction. Cases 2–7, 9, 10, 19 and 20 used the longer passages for the final scores. Selected-text capture was not exercised.

The independent matcher run used manually normalized fields plus the original short excerpt. Original phrasing could still conflict with the corrected fields. That run tests matching with better input; it is not a second end-to-end review with all original-page evidence. No matcher code changed during measurement.

## Results

| Measure | Normalized matcher | Packaged extension, including fallback |
| --- | ---: | ---: |
| Overall verdict agreement | 15/20 (75%) | 10/20 (50%) |
| Exact mandatory statuses | 55/68 (81%) | 29/68 (43%) |
| Correctly resolved passes | 34/45 | 14/45 |
| Correctly resolved failures | 7/9 | 3/9 |
| Reference unknowns retained | 14/14 | 12/14 |
| False passes / reference failures or unknowns | 0/23 | 0/23 |
| False passes / predicted passes | 0/34 | 0/14 |
| False failures / predicted failures | 0/7 | 4/7 |
| Full-time preference agreement | 5/6 | 5/6 |

**Capture and review.** The toolbar captured the intended posting in 8/20 attempts (40%); none of those eight selected the wrong posting. Captured title and employer identified the correct vacancy in 8/8 and 8/8 respectively, allowing Intern/Internship variants. A separate work-mode field correctly represented remote work in 4/8; it was absent in the other four. Employment type agreed in 7/8, with the contract conflict in case 15. Both benchmarked city requirements among toolbar captures received country-only field values (0/2 correct city fields). Manual fallback produced a worksheet and verdict in 12/12 cases; five of those twelve verdicts agreed with the labels. Five of eight direct-capture verdicts agreed. For any-correction frequency, 12/12 fallback worksheets lacked at least one separate title/employer field and five direct captures had a missing or discrepant evaluated field (11, 12, 15, 17 and 18). Together this gives **at least 17/20** worksheets with a missing or discrepant field. Actual user editing frequency and duration were not measured.

**Evidence and uncertainty.** Against the frozen reference there were two city false failures and two pay false failures, all on cases 11–12. The captured fields contained country-level India and an unpaid salary value. The indexed public view labelled Hyderabad and did not disclose salary. A later live Chrome check confirmed Hyderabad in the page titles but could not reproduce the indexed salary text in the rendered body. Classify the pay outcomes as source disagreements, not verified employer pay. Case 15's displayed employment evidence was the structured FULL_TIME field. The reference also contained an initial contract and possible future transition. That is a false **preference** pass. A complete second-person audit of every excerpt's attribution was not performed.

## Case ledger

Status strings below follow the profile-specific orders above. Each triple is **reference / normalized matcher / packaged extension**. The verdict column compares reference with packaged output. Links identify source postings and may expire.

| ID | Posting | Profile | Final input | Status triple | Verdict | Diagnosis |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | [PODIEM App](https://in.linkedin.com/jobs/view/flutter-backend-intern-ai-assisted-development-%E2%80%94-claude-codex-%E2%80%94-final-year-students-btech-at-podiem-app-4464204187) | H | manual excerpt | PPPP / PPPP / UUUP | Meets → Verify | Bare title and city did not populate their review fields; explicit pay survived. |
| 2 | [Samvini Digital Pvt. Ltd.](https://in.linkedin.com/jobs/view/information-technology-software-engineer-intern-at-samvini-digital-pvt-ltd-4498894103) | H | manual passage | PPPP / UUUP / UUUP | Meets → Verify | Hybrid suffix and general title obscured full-stack duties and city. |
| 3 | [Skylinx Global Solutions](https://in.linkedin.com/jobs/view/software-engineering-intern-%E2%80%93-backend-frontend-qa-automation-3-month-internship-at-skylinx-global-solutions-4484317274) | H | manual passage | UPPF / UUUF / UUUF | Incompatible → Incompatible | Unpaid status survived; the city inside a multi-part address did not pass. |
| 4 | [Stackular](https://in.linkedin.com/jobs/view/full-stack-developer-intern-at-stackular-4489554891) | H | manual passage | PPPP / PPUU / PPUU | Meets → Verify | Monthly stipend lacked a currency marker; street and city were treated as alternatives. |
| 5 | [Mercari, Inc. (India)](https://in.indeed.com/viewjob?jk=6216df001e737951) | B | manual passage | PFPU / PFPU / UUUU | Incompatible → Verify | Hybrid policy and location were missed in pasted board formatting. |
| 6 | [Noesis IT](https://in.indeed.com/viewjob?jk=8a53f9f6088c1007) | B | manual passage | PPPF / UPPF / UUUF | Incompatible → Incompatible | Experience failure survived; work-from-office and full-time formatting needed correction. |
| 7 | [CSG](https://in.indeed.com/viewjob?jk=33eda0a0e8b3f90e) | B | manual passage | PUPU / PUPU / UUUU | Verify → Verify | Location and employment were present in board metadata and lost on paste. |
| 8 | [CSC](https://in.indeed.com/viewjob?jk=8099dc8636f0d82e) | B | manual excerpt | PFPU / PFPU / PFUU | Incompatible → Incompatible | Explicit hybrid mode drove the correct rejection; employment remained unknown. |
| 9 | [Klanvision](https://api.unstop.com/internships/full-stack-developer-internship-klanvision-1770413) | H | manual passage | PPPU / PPPU / UUUU | Verify → Verify | Registration text and unlabelled title yielded no usable role or city. |
| 10 | [BetweenBreaks](https://api.unstop.com/internships/sales-marketing-internship-betweenbreaks-1842034) | H | manual passage | FFPP / FFPP / UUUP | Incompatible → Verify | Excluded sales title failed to reach the matcher as a role; explicit stipend survived. |
| 11 | [Heizen](https://unstop.com/internships/software-development-engineer-internship-heizen-1750623/amp) | H | toolbar | PPPU / UUPU / UUFF | Verify → Incompatible | Correct employer and posting; captured country and unpaid salary differ from the reference view. |
| 12 | [DraconX](https://unstop.com/internships/backend-developer-internship-draconx-1594385/amp) | H | toolbar | PPPU / PPPU / PPFF | Verify → Incompatible | Same country and pay discrepancies as case 11; the backend title was recognized. |
| 13 | [Metaworkers.ai](https://wellfound.com/jobs/5137561-backend-engineer-ai-coworkers-platform-remote-india) | R | toolbar | PUP / PUP / PUP | Verify → Verify | Remote and employment passed; backend-specific duration remained uncertain. |
| 14 | [FunnelStory](https://wellfound.com/jobs/3150036-principal-backend-engineer-go) | R | toolbar | PFP / PUP / PUP | Incompatible → Verify | 84-month structured floor was missed in the verdict when scoped requirements were also present. |
| 15 | [Dumbl](https://wellfound.com/jobs/4962656-python-backend-engineer-remote-india) | R | toolbar | PPU / PUF / PPP | Meets → Meets | Hard verdict matched; FULL_TIME produced a soft pass despite the initial contract. |
| 16 | [WeKnow Group](https://wellfound.com/jobs/3721618-backend-engineer) | R | toolbar | PUP / PUP / PUP | Verify → Verify | Remote work passed; a backend-specific range stayed uncertain. |
| 17 | [Flex](https://jobs.lever.co/Flex/151e09c6-398f-4fe0-8da7-8fd7814d1bae) | R | toolbar | PUP / PUP / UUP | Verify → Verify | Remote / USA arrived as a location, leaving work mode unknown. |
| 18 | [TeamSnap](https://jobs.lever.co/teamsnap/c64f4d2c-8147-4f50-bd82-9182fdbca94e) | R | toolbar | PUP / PUP / UUP | Verify → Verify | Remote arrived as a location, leaving work mode unknown. |
| 19 | [LinkedIn](https://jobs.smartrecruiters.com/LinkedIn3/744000162220239-senior-software-engineer-systems-infrastructure) | B | manual passage | PFPU / PFPU / UUUU | Incompatible → Verify | Hybrid policy lost in manual input; corrected fields give the expected rejection. |
| 20 | [Eurofins](https://jobs.smartrecruiters.com/Eurofins/744000097294047-software-engineer) | B | manual passage | PUPF / PUPU / PUUU | Incompatible → Verify | Pasted location passed; the lower end of the stated range exceeded the candidate total. |

## Development priorities

1. **Avoid unsupported hard failures from coarse or disputed fields.** A country-only locality cannot disprove a city requirement. For pay, show the precise structured claim and its provenance; research the discrepancy before introducing any platform-specific rule. Recoverable uncertain cases should remain reviewable.
2. **Respect a decisive total-experience failure even when another criterion is scoped.** Case 14 supplied a seven-year floor for a five-year candidate. A second, skill-specific duration does not rescue that gap. Distinguish independent requirements from alternative eligibility paths.
3. **Reconcile current employment with conversion language.** Case 15 passed a full-time preference on header evidence alone. Preserve the contractual and future-conversion excerpts in the worksheet.
4. **Improve manual review and common compensation wording.** Make missing title/employer inputs apparent after paste. Treat a positive explicitly named monthly stipend as pay even when its currency is unspecified; currency and amount disclosure are separate questions.

Four minimal synthetic known-gap tests accompany the results. They use Vitest expected failures so a behavioral fix prompts promotion to a normal regression test. More live cases are needed for guaranteed city choice, alternative assignments and employer-preferred experience. The data supports targeted fixes before another eligibility feature.

[Reference inputs](reference.json) · [Frozen profiles](profiles.json) · [Per-case captured fields, reason codes and verdicts](observations.json)
