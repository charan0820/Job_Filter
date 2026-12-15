# Job Lens

Job Lens is a local Chrome extension for reviewing job listings against a saved candidate profile. It separates mandatory compatibility, technical mentions, preference alignment and missing information. Open each requirement to inspect the exact listing evidence.

## Start here

Reload the unpacked extension after building. Open **Set up profile** in the toolbar to import a résumé or enter preferences manually. You can also try a sample or skip setup. In **Profile**, choose a section and a priority to reveal its fields. Choose **All sections** for the complete editor. Saving accepted suggestions never uploads a résumé.

- **Upcoming** is home. Open an event to review it or add a follow-up to a saved job.
- **Jobs** is the list of opportunities. Search by role or employer, expand **Filters**, or select a job to review its evidence and application. Use **Compare** for two to four jobs.
- **Applications** keeps your board. **Archive** holds jobs you’ve put aside.
- **Settings** manages appearance, reminders, source access, backups and clearing local data. Appearance follows the device until you select Light or Dark.

Use **Open panel** on a supported job page to follow the active listing in that window. Automatic screening requires an individual site grant. Keep the panel open while switching listings. Check the title before saving. A new selection invalidates the previous save action. Access to additional websites is never required for manual review.

On workspace pages, press **Ctrl+K** or **Cmd+K** outside a text field to search actions. Use arrow keys and Enter to select, Escape to close, or the **Actions** button in navigation. Use Tab and Shift+Tab to move between controls. Closing a detail pane returns you to the list. Recent stage changes, follow-ups and archive actions offer Undo for up to 30 seconds.

## India employer feeds

Under **Settings → Open a feed**, select the employer. The browser shows the employer’s public JSON data. Open Job Lens again on that tab.

- **Check … jobs once** adds up to 100 postings to Opportunities using temporary tab access. You can review the original posting and open a verified Lever application link when available.
- **Check internships only** limits a one-time check to roles explicitly labelled intern or internship in the title or employment type. It does not restrict the country. Use **Role type → Internships only** in Opportunities to filter saved jobs.
- **Paytm** offers two one-time feed pages in the same picker. Open each page separately and check either all postings or just internships. The second page starts after the first 100 results. Listings may shift as the employer updates its feed.
- **Enable Lever discovery** requests optional access to api.lever.co. It checks all roles on the eight listed feeds independently of Remote OK. Each visible visit refreshes those listings while retaining application progress. If you enabled the original three feeds, disable and re-enable Lever discovery to include the five new boards. Disable it before opening a feed if you only want to import internships.

Use **Related listings → Cross-site duplicates** to compare matching employers, titles and locations on different sites. **Possible reposts** looks for different links on the same site with at least 120 characters of matching normalized description. Job Lens recognizes common title variations such as “Sr.” and “Senior” and alternate spellings such as Bangalore and Bengaluru. Expand a suggestion to review the other record and its application stage. Similar openings may be distinct vacancies. Each keeps its own link, notes and status.

The employer picker uses the [Lever Postings API](https://github.com/lever/postings-api). The board name identifies the publishing organization. Check each posting for the hiring entity and eligible locations. The feeds may include roles outside India. No applications are submitted.

## Automatic discovery on Remote OK

Choose **Settings → Open a feed → Remote OK**. On the [public JSON feed](https://remoteok.com/api), open Job Lens again, choose **Enable Remote OK discovery** and grant Chrome site access. The raw JSON page is expected. Job Lens checks up to 100 identifiable postings from that page against your profile and adds them to **Jobs**. Subsequent visible feed visits refresh matching IDs while preserving tracking and edits. The popup shows the last result.

For a narrower feed, use **Import multiple listings → Import from Remote OK** and enter tags such as python or react. You can also [open a filtered feed](https://remoteok.com/api?tag=python). See [Remote OK’s feed documentation](https://www.remoteok.com/faq).

Discovery starts off. **Disable Remote OK discovery** stops future collection and keeps existing records. Manual preview remains available without a persistent grant. On Unstop, Indeed (India or US), a Naukri job detail page, LinkedIn Jobs or Internshala, open Job Lens, choose **Enable automatic screening** for the site and allow site access. Pin the toolbar icon. Opening a job or switching its detail panel updates the badge. **Fit** meets your requirements, **Miss** fails a requirement, **Check** needs verification, and **Setup** means you need mandatory criteria. An ellipsis means the description is unavailable. Hover for the reason. Screening runs locally. Choose **Save current match** in the popup to keep the screened evidence and original posting link in Opportunities. A repeat save keeps the existing record. If the listing changes while the popup is open, reopen Job Lens to save the new match. Disable screening under **More tools** or **Settings**. For several jobs, choose **Import multiple listings** and paste the copied cards to screen the batch. Choose which results to save. See the [development roadmap](docs/roadmap.md).

## Job safety

Safety screening runs on the device even without a profile. It checks captured text for applicant fees, refundable deposits, early-exit penalties, sensitive information requests and conflicting pay claims. It also checks available link destinations. Expand a warning to see its evidence and a suggested next step.

An urgent warning puts a red **Risk** badge on the current tab. A **Caution** leaves the eligibility badge visible. Open the popup to see warnings alongside eligibility. In Opportunities, **Job safety** filters by the highest severity. Warnings never change eligibility, ranking or application status.

Job Lens asks before opening a flagged destination or an external posting or application with an urgent warning. Cancel is focused by default. This affects links opened from Job Lens only.

Automatic board readers inspect up to 30 visible description and identifiable Apply links per listing. Added link metadata contains the origin, any displayed hostname and a credentials indicator. Screening never visits destinations or resolves short links. It cannot see hidden redirects or destinations generated after clicking a button. Existing records are checked using available evidence when you open Opportunities. Save the current match again to update link metadata for a saved board capture.

These English-language rules can miss concerns or flag legitimate wording. No findings does not establish that an employer is legitimate. Warning excerpts mask common sensitive values. Original listing text and saved URLs remain part of local records, so avoid pasting personal information.

## Academic eligibility

In **Edit profile**, choose Mandatory, Preferred or Ignore for each academic criterion. New criteria start on Ignore for existing profiles. Enter degree names separated by commas, your actual or expected graduation year and your CGPA out of 10. A mandatory check with missing evidence leads to **Needs verification** unless another requirement fails.

Under **Academic marks**, enter Class 10, Class 12 and graduation percentages from 0 to 100. Leave any unknown scores blank. One priority covers all three stages. Job Lens checks the stages explicitly named in the listing, including shared minimums such as “70% in 10th, 12th and graduation.” It keeps CGPA separate. Conflicting cutoffs and unspecified stages need verification.

Under **Education gaps**, enter the total number of whole months you paused your studies. Enter 0 for uninterrupted study. Job Lens compares this total with explicit no-gap rules and maximums in months or years. A one-year maximum allows 12 months, while “less than one year” allows up to 11. Limits per break, exceptions and conflicting rules need verification. Employment gaps are excluded.

In **Edit profile**, choose Required or Preferred for each work condition you want to screen. Existing profiles ignore these filters until you enable them.

- **Notice period** compares remaining days against immediate starts and explicit joining limits. Enter 0 if you can start immediately. A week counts as 7 days and a month as 30. A separate joining date filter handles calendar dates. Negotiable and conflicting limits need verification.
- **Shifts** lets you select day, evening, night, rotating and weekend availability independently. For example, rotating shifts including weekends require both selections. If only one of “day or night” works for you, verify who chooses the shift.
- **Relocation** lets you accept any destination, list specific cities or say you cannot move. City matching ignores case and extra spaces. Use the spelling in the listing. An unspecified destination needs verification when you restrict cities. A work location or relocation benefit alone does not establish a required move.
- **Service agreements** compares a stated bond or minimum service period with the longest commitment you accept in whole months. Enter 0 to reject any required bond. A one-year bond fits a 12-month limit. A required bond with no duration fails a zero limit and needs verification for other limits. Silence about bonds does not count as a no-bond promise. Review exit fees and repayment clauses separately.

- **Branch or specialization** accepts a single field. Common abbreviations such as CSE match their full names. If a listing combines degree and branch, enable both checks to evaluate them separately. Confirm whether related fields qualify when the wording is unclear.
- **Academic backlogs** compares your pending subject count with explicit limits. Enter zero if none are pending. The separate history question covers previously cleared backlogs. If you have cleared backlogs and a listing just says “no backlogs”, Job Lens asks you to verify the rule.
- **Student eligibility** uses the status you choose, independently of graduation year. Final-year students count as enrolled. An invitation for graduates to apply does not automatically rule out students.

Try a listing with these lines in a single review or bulk import.

~~~text
Degree: B.E. / B.Tech
Eligible branches: CSE / IT
Eligible batches: 2025–2027
Minimum CGPA: 7.5/10
No active backlogs
Final-year students only
~~~

The degree check compares named credentials. Confirm equivalent qualifications separately. Job Lens treats unscaled CGPA cutoffs above 4 through 10 as ten-point scores. It leaves lower unscaled cutoffs, percentages and other scales for verification. Explicit employer preferences appear under preference alignment.

## Internship timing and application deadlines

In **Edit profile**, set your maximum internship duration in weeks or months and the earliest date you can join. Each check starts on Ignore. A duration range that crosses your maximum, mismatched units, or a start date already in the past needs verification. Immediate starts use today’s local date.

Job Lens recognizes explicit lines such as “Duration: 4 months”, “Join by 15 June 2027” and “Apply by 1 Jun 2027”. Use a four-digit year and either a named month or YYYY-MM-DD. Ambiguous numeric dates stay unconfirmed.

Application status is separate from your compatibility verdict. Date-only deadlines stay open through the local calendar day. Timestamps with an explicit time zone use the publisher’s cutoff. **Jobs → Filters → Availability → Exclude closed** hides expired jobs and explicit closures. You can still save expired jobs for your records. The extension checks the information captured from the listing and does not revisit the site to confirm whether applications reopened.

## Import multiple listings

Choose **More tools → Import multiple listings** in the popup and paste up to 50 jobs. Job Lens recognizes linked cards in some rich clipboard formats from LinkedIn, Naukri, Internshala, Indeed and Unstop. Indeed links need a job key in the URL. Unstop links need a job or internship path ending in a numeric ID. Check the detected boundaries, titles and links. If your browser copies plain text, put each posting URL on a separate line and separate jobs with a line containing only `---`. Add labels such as `Title:`, `Company:`, `Location:` and `Stipend:` where needed. Choose **Preview listings**, select the jobs you want and save them to **Jobs**. Bulk import evaluates the cards you paste.

For a live sample, open the [Remote OK feed](https://remoteok.com/api), click the extension and choose **Preview Remote OK jobs**. Save selections before changing pages. Saved jobs link back to Remote OK. After building, run `npm run test:import` locally or `npm run test:import -- --live` to include the live feed.

## Try Milestone 1

Use Node.js 24 and npm 11. From the repository root run:

```sh
npm ci
npm run build
```

In desktop Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select **dist/** inside this repository. The generated manifest is **dist/manifest.json**. Pin Job Lens if desired.

1. Open Job Lens and choose **Set up profile**. Select each criterion's priority, enter values, and save. To try the reference candidate, select **Load demo values**, then **Save profile**. A new installation starts empty.
2. Open a job listing and select **Capture current listing** in the toolbar popup. The review opens in a dedicated extension tab. When structured data is unavailable, select the relevant text on the original page and capture again, or use **Paste a listing**. **Try a sample** works offline.
3. Check the fields, make corrections, then select **Evaluate listing**. Inspect the most important reason, compensation, location and evidence. Switch back to the source tab as needed. Refreshing or closing the worksheet discards its draft.
4. Use **Review another listing** to paste new text or use the toolbar on another site. The saved profile is reused. **Edit profile → Clear saved profile** deletes it after confirmation.

When pasting a description, you can enter the job title and employer separately if the posting displays them above the description. Labelled lines such as `Position title:` and `Company:` also fill the review fields. The worksheet keeps the original text available when you edit a field.

For a quick manual test, use the demo profile and paste the following:

```text
Title: Backend Engineering Intern
Employer: Example Circuits (synthetic)
Work location: Hyderabad
Paid internship.
Required skills: Python, SQL.
```

The expected verdict is **Meets requirements**. Delete the pay sentence from a fresh paste and the same profile should receive **Needs verification**.

In **Edit profile → Suggest profile details from a résumé**, choose a text-based PDF or Word (.docx) file up to 5 MiB, choose a UTF-8 .txt file up to 64 KB, or paste text. Select **Find profile suggestions**. For scanned or password-protected documents, use a selectable-text export or paste the text.

After evaluating a job, open **Technical alignment → Compare résumés for this job**. Choose one to five PDF, DOCX or TXT files and select **Check skill coverage**. Job Lens ranks versions by how many required skills each mentions, then preferred skills, then other recognized terms. A gap means the reader could not find the term in that version. Review the listing excerpts to check how the employer describes each skill. Closing the comparison clears its files and results. The comparison runs locally and leaves your profile and eligibility verdict unchanged.

Review the supporting lines for degree, branch, graduation year, CGPA and professional experience. Edit individual suggestions before accepting them. Degrees are added to the list. For fields with one value, choose the suggestion that matches the qualification you want to use. Skills still have individual accept and reject controls. Filter priorities stay unchanged. Choose **Save profile** to persist the accepted values or **Cancel** to discard the draft.

Experience is an estimate. Job Lens recognizes explicit totals and month ranges such as “Jan 2023 – Jun 2024” or “01/2025 to Present” under a work experience heading. It counts both endpoint months, counts overlaps only once, and excludes gaps and clearly labelled internship and project entries. Year-only ranges are too ambiguous to count. Review multi-column résumés and roles with partial months carefully. CGPA suggestions use a ten-point scale. Unscaled scores above 4 through 10 are labelled as assumptions. Percentages and four-point GPAs are not converted.

In **Edit profile → Professional experience**, choose Mandatory or Preferred and enter your career total, years beside individual entries in **Skills**, or both. Enter 0 for no experience and leave unknown values blank. For example, 1.5 years beside Python meets “18 months of Python required.” Each skill is checked independently, and employer preferences stay in Preference alignment. Renaming a skill clears its years. Existing profiles start with blank skill durations.

In **Edit profile → Work authorization**, choose a priority, one country of work and when you need visa sponsorship. Changing the country clears the status. Job Lens checks explicit policy statements against your answer and shows the source text under **View evidence**. A missing policy, unclear country, conditional offer or conflicting statements need verification. Existing profiles default to Ignore.

In **Edit profile → Certifications**, enter current credentials separated by commas. Confirm the list is complete to let a missing required credential fail the check. Confirm an empty list if you hold none. Editing the list clears confirmation. Job Lens recognizes exact names and a small set of aliases such as PMP and Project Management Professional. Employer preferences appear separately. Review the cited wording for equivalents, deadlines or unclear conditions.

Under **Edit profile → Compensation**, select Mandatory or Preferred and **Minimum salary or stipend**. Choose INR, USD, EUR or GBP and enter a whole monthly or annual amount. Examples include `Stipend: ₹20,000/month` and `Salary: 6–8 LPA`. The matcher uses 12 months per year. A range crossing your threshold, an unspecified period or a different currency needs verification.

## Rank and compare opportunities

In **Jobs**, choose a **Ranking preset**. Job Lens remembers your last preset locally. Every preset ranks confirmed matches first, then jobs needing verification, jobs with no mandatory requirements and incompatible jobs. Within each group the presets use these priorities.

| Preset | Priorities |
| --- | --- |
| Balanced | Confirmed preferences, target role, skill overlap, location and work mode, then compensation alignment |
| Skills | Matched required skills, then total skill matches |
| Pay | Highest disclosed annual lower bound in your minimum-pay currency, defaulting to INR |
| Location & work mode | Confirmed location and work arrangement preferences |

Balanced factors break remaining ties, followed by the listing ID. **Why this rank** explains the first difference from the preceding full-list rank. Filters and alternate display sorts preserve these ranks in the dashboard and CSV.

Monthly pay uses 12 months per year. ₹50,000/month and 6–8 LPA both have a lower bound of ₹6,00,000 per year. This is a comparison rate, not a prediction of total internship earnings. The Pay preset falls back to Balanced for other currencies, unsupported periods and unclear amounts. **Salary by currency and pay period** groups currencies separately and keeps hourly and weekly disclosures in their own groups. No exchange rates are used. A saved compensation correction controls the displayed amount and sorting. The eligibility check still considers conflicting publisher evidence.

Select **Compare** on two to four jobs, then choose **Compare jobs**. Columns stay in selection order. Turn off **Differences only** to inspect shared criteria. Expand **Details** for evidence and verification questions. The selection survives searches and filter changes in this tab and clears on reload.

Closed and expired jobs stay in storage. **Availability** lets you include them or show only closed jobs. The **Follow-ups** shortcut includes closed jobs with due reminders. **Reset filters** restores the open-job view.

## Manage applications

Choose **Applications** in workspace navigation. Untouched discoveries stay in the list. Move a card by dragging it or using its stage menu. Moving to Applied records the first application date. Open a card to correct that date, review history or schedule interviews. Existing records retain their known dates without inventing past transitions.

Use **Add interview** for each round. Specify the time zone, duration, format, meeting link or location, preparation notes and outcome. Saving a round changes the application stage only when you choose to move it. Resolve ambiguous daylight-saving times by entering the equivalent time in another zone.

**Upcoming** brings together follow-ups, deadlines for Saved and Considering jobs, and scheduled interviews. Deadline alerts default to 24 hours before closing. Interview alerts default to 24 hours and 1 hour before each round. Follow-ups use 9 AM local time. Change the defaults or override an individual item in minutes. Enter `mute` to silence it. Desktop notifications are optional and use a generic message. Chrome may delay delivery while the device sleeps or the browser is closed.

**Bulk edit** lets you select visible jobs or individual rows. Check the hidden selection count before changing stage, setting or clearing a follow-up, archiving, restoring or deleting. Archive hides records from the active list, board and reminders. Use **Archive** to find them again. Undo is available for the latest reversible batch for up to 30 seconds while the extension worker remains active. Permanent deletion requires confirmation and removes interviews and history too. **Clear opportunities** also clears archives.

### Local backup and restore

Open **Settings → Backup and restore** to export all jobs, archived records, corrections, notes, history and interviews. Optionally include your profile, ranking preset, appearance and reminder defaults. Access grants and desktop notification consent stay on the device. The export limit is 40 MiB before encryption. The default format uses AES-256-GCM with a fresh salt and IV and a PBKDF2-SHA-256 key derived over 600,000 iterations. Keep your password separately. Plain JSON exposes all included personal information to anyone with the file.

Choose a file and **Preview merge**. New records are added and identical records skipped. Conflicts default to **Keep current**. **Use backup** replaces that record together with its history and interviews. Review profile and preference replacement separately. Records are merged in one database transaction, then optional settings are applied separately. Job Lens recalculates screening locally.

## Try Opportunities with the local careers pilot

Build and reload the unpacked extension. Run `npm run pilot` and open [the local careers page](http://127.0.0.1:41739/job-lens-pilot/jobs). Open the toolbar popup and choose **Enable discovery on this site**. Chrome requests optional loopback access. The collector checks the exact pilot origin, port and job-page path.

1. Open **Jobs** from the popup to see the discovered cards. Visit the backend posting to supply the details missing from its card. The dashboard updates its existing row.
2. Expand **Why this rank** to inspect the tie-breakers. Switch the ranking preset to explore different priorities.
3. Select **Review evidence** to use the worksheet. **Save corrections to opportunity** updates the saved edits and rank. For jobs on other sites, capture or paste a listing, evaluate it, then choose **Save to Opportunities**. Check the optional original posting URL before saving. A repeated URL opens the existing record for review. Without a URL, Job Lens checks for the same captured fields, title and employer edits. Unsaved worksheets stay temporary.
4. Expand **Track application** to record progress or mark a posting closed. Application progress survives closure, profile edits and browser restarts. Use **Delete opportunity** for one record or **Clear opportunities** for the whole list. Disabling discovery stops collection and preserves saved records.
5. Search by job title, employer, location or website. Combine **Eligibility**, **Application stage** and **Availability** to narrow the list. **Reset filters** restores the default filters while keeping the selected sort and preset.
6. Choose **Add notes** to keep follow-up questions or interview details on this device. **Edit notes** reopens the saved text. Save an empty note to clear it. Notes stay separate from screening evidence and are deleted with the opportunity.
7. Under **Track application**, choose **Set follow-up** and save a date. The toolbar popup counts overdue follow-ups and those due today using your device’s calendar. Choose **Follow-ups** to open both groups together, earliest first. The shortcut appears only when something is due. Reschedule or clear dates from **Track application**.

The pilot serves synthetic listings. A live adapter requires an authorized origin, agreed routes and a comparison of visible postings with discovered records.

8. Choose **Export CSV** to download the visible opportunities in the selected order. The file includes the full-list rank, corrected job details, verdict, application stage, closure, dates and posting links. Private notes, listing descriptions and profile data are excluded.

The Job Lens toolbar counts overdue and due follow-ups and upcoming alerts. Chrome alarms refresh the count at local midnight and scheduled reminder times. Active tab screening can override the count.

## Development and verification

| Command | Purpose |
| --- | --- |
| `npm run dev` | Watch source files and rebuild dist. Reload the unpacked extension in Chrome after changes. |
| `npm run typecheck` | Check strict TypeScript types. |
| `npm run lint` | Run ESLint. |
| `npm test` | Run unit, extraction, profile, and regression fixtures. |
| `npm run build` | Type-check and build the packaged extension. |
| `npx playwright install chromium` | Install the matching Chrome for Testing binary for the browser suite. |
| `npm run test:browser` | Exercise the built dist in a disposable browser profile with a loopback fixture server. Build first. |
| `npm run test:safety` | Verify safety badges, link changes on five board fixtures, popup evidence, filtering and confirmation in a disposable browser. Build first. |
| `npm run test:ux` | Check themes, navigation, keyboard commands, onboarding and popup tools. |
| `npm run test:accessibility` | Check WCAG rules with local axe-core, the accessibility tree, forced colors and reflow. |
| `npm run test:notifications` | Verify Chrome notification registration with a pre-granted disposable test profile. |
| `npm run test:applications` | Check history, board controls, interviews, reminders, archives, bulk undo, deletion and encrypted restore in disposable Chrome. Build first. |
| `npm run test:comparison` | Check selection, evidence, responsive layout, CSV ranks, safety confirmations, live updates and preset persistence in disposable Chrome. Build first. |
| `npm run test:opportunities` | Exercise the local pilot, ranked dashboard, evidence and tracking in disposable Chrome. If the pilot is already running, use `npm run test:opportunities -- --reuse-pilot`. |
| `npm run test:remote` | Check Remote OK and Lever discovery in a temporary Chrome profile. Add `-- --live` to compare the dashboard against public feeds. |
| `npm run test:live-boards` | After building, check toolbar verdicts on two live listings per board in disposable Chrome. For Unstop, add `-- --unstop-only --headed`. For Indeed India alone, add `-- --indeed-only --headed`. LinkedIn may rate-limit signed-out sessions. |

The browser suite uses Chrome's extension debugging protocol to load the local build and invoke the real toolbar action. The debug flag applies only to that disposable test process.

## Architecture

- Manual capture uses a read-only top-frame snapshot and an originating-tab check. Automatic discovery uses an MV3 worker and independent optional grants for the local pilot and Remote OK. IndexedDB transactions merge observations and keep user edits and status separate.
- The extractor accepts JobPosting JSON-LD, explicit selections and manual input. It walks arrays and @graph records, groups equivalent records only when their parsed JSON string representations match exactly, and requests a choice when distinct postings are identifiable.
- The worksheet retains original fields and correction provenance. The pure evaluator accepts a typed profile and normalized listing without DOM, storage, time or network access. Each criterion produces a stable reason code and evidence. The profile module validates the versioned schema at both read and write.
- The review and profile interfaces use vanilla TypeScript, semantic HTML, local icons and system fonts. The PDF and DOCX readers are packaged locally and loaded on demand.

## Troubleshooting and limits

Chrome-internal pages, inaccessible frames, changed tabs and oversized structured data can require manual paste. A structured posting may omit pay or location. Capture success alone does not establish either fact. Use the review form to inspect the publisher's data.

The bounded English matcher supports documented phrases and simple place names. Spelling variations, complex negotiation language, geography, unusual role names, HTML formatting and abbreviations can produce missed or incorrect conclusions. The candidate can compare the cited evidence with the original. Confirm personal eligibility, certifications and any visa conditions independently.

Desktop Chrome for Testing was exercised with synthetic listings and a 20-posting benchmark. Eight real postings produced toolbar captures and twelve used manual paste. Broader job-board coverage, other browsers, full screen-reader behavior and store distribution remain unverified. A malformed or unsupported saved profile can be replaced or cleared explicitly from Edit profile.

## Project references

- [Worksheet design system](DESIGN.md)
- [Decision rules and fixture contribution guide](docs/decision-rules.md)
- [Permissions, data lifecycle and input limits](docs/privacy.md)
- [Verification results and remaining gaps](docs/verification.md)
- [20-listing benchmark results](docs/benchmarks/2026-12-08/README.md) and [repeat-run protocol](docs/benchmark.md), plus the [matcher update comparison](docs/benchmarks/2026-12-08/matcher-update.md)

**Git checkpoint.** After reviewing the verification report and local diff, this milestone is ready for the owner's push decision. Remote pushes, publication and deployment require separate authorization.
