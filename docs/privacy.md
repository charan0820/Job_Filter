# Privacy and security

The two Paytm feed URLs are one-time sources and are excluded from automatic discovery even with the Lever host grant. Indeed and Unstop paste support reads the content supplied in the import field. Repost comparison uses the local collection and does not fetch links or merge application histories.

Lever discovery uses only the employer feeds listed in Settings. A one-time check uses activeTab. Ongoing discovery requires the optional https://api.lever.co/* host grant and a separate Lever setting. Earlier opt-ins remain limited to Meesho, Fam and CRED. Enabling discovery on this version also includes Wayground, Hevo Data, Merkle Science, Weekday and Drivetrain. The worker verifies the sender, visible page and exact feed URL. It accepts original posting and application links only when they match the same board and posting ID on jobs.lever.co. Disabling Lever discovery keeps your local jobs and leaves Remote OK settings unchanged. Cross-site duplicate detection compares local records without contacting either website.

Remote OK discovery is optional. Chrome grants host access to https://remoteok.com/* when you approve it. The extension registers a top-frame signal on the API path. The worker accepts only the exact HTTPS feed or a single tag or tags query, checks the tab address again and reads the visible feed once per visit. No background feed requests run. Opening a filtered feed sends your chosen tags to Remote OK. The extension does not send your profile, résumé or tracking data. The feed is limited to 8 million characters and discovery saves up to 100 distinct postings with numeric IDs. Discovery stores an enable flag and a short result message locally. Disable discovery from the popup to remove the grant. Previously saved jobs remain until you delete them.

Bulk import reads only content pasted into the listing field. No clipboard permission is requested. Rich markup is parsed in an inert template and never inserted into the page. Review links before saving. Recognized board links lose tracking parameters, while other links may retain them. The optional Remote OK preview reads the open feed once through activeTab after a toolbar action. Opening the feed contacts Remote OK in the browser. Preview data stays in the review tab until you save selected jobs locally.

Manual capture uses activeTab for a user-initiated grant and scripting for a one-shot top-frame snapshot. Automatic discovery requires a separate optional Chrome grant for the loopback host and the site's enable setting. The MV3 worker registers the isolated collector on enable. Collection runs on the visible local pilot at port 41739 under `/job-lens-pilot/jobs`. The worker checks the sender, route and current tab URL before accepting observations. Permission removal disables collection. Chrome host grants cover ports on the named host, while the collector enforces the narrower pilot origin.

The popup binds manual capture to the originating tab ID and SHA-256 digest of the page URL. The review tab removes the capture fragment immediately and checks the granted tab before capture. The snapshot verifies the address again. A linked opportunity worksheet retains its local record identifier in the extension-page fragment so it can reopen the record after reload. A dynamic site can change its listing without changing its URL, so the candidate reviews the captured fields.

With automatic screening enabled, the open job tab holds its latest screened text in memory. Choosing **Save current match** checks the tab, permission, posting URL and visible text before writing the evidence to Opportunities. Repeat saves retain the existing record and application history.

Chrome local storage holds the validated profile and discovery settings. Profile deletion removes its key and triggers a new evaluation of saved opportunities. IndexedDB holds discovered job evidence, posting links, derived evaluations, explicit corrections and tracking information. Closing an ordinary worksheet discards the draft. A linked worksheet reopens its saved record and discards unsaved edits. Résumé files, text, source excerpts and date ranges are temporary. Closing the résumé panel clears unaccepted suggestions. Only accepted profile values, including skills, education and total professional experience, persist when you save. Opportunity deletion is independent of profile deletion.

Choosing **Save to Opportunities** on an evaluated worksheet stores the captured listing, corrections and optional posting link locally. Check the link before saving because the original address can include query parameters. A repeated save preserves the existing record and application status.

JSON-LD is parsed as data. Plain-text descriptions and evidence are rendered with DOM text APIs. The manifest blocks outbound connections and remote scripts. Extension code does not log user inputs. The website may make its own requests independently.

## Bounds and failure handling

- A snapshot accepts at most 48 JSON-LD elements, 256,000 structured-data characters, 5,000 traversal nodes, and 20 distinct postings. A single field is limited to 64,000 characters and a posting to 256 structured evidence entries.
- Manual text, selection and pasted résumé input are limited to 64,000 characters. The local reader accepts UTF-8 .txt up to 64,000 bytes and .pdf or .docx up to 5 MiB. Text-based PDFs are limited to 40 pages. Word import reads body text (including tables) with a 2 MiB decompression limit per parsed XML part. Extracted text is limited to 64,000 characters. The readers process local bytes and do not render the document or perform OCR. Unsupported or malformed files leave saved data intact.
- Each profile list allows 100 entries of up to 100 characters each. Storage parsing allowlists known fields. A malformed or newer schema can be reviewed and replaced or cleared explicitly.
- Inaccessible pages, changed tabs, ambiguous records and oversized data offer selected text or manual input as appropriate. Cross-origin frames are outside the snapshot.

## Verification

The isolated browser test inspects stored keys, accepted and rejected résumé suggestions, the absence of a raw résumé marker in storage and captured console output, and profile deletion. It monitors HTTP(S) requests originating in extension frames and checks for page errors. Unit tests cover bounded parsing, inert display text, irrelevant structured properties and imperative text in a listing. These checks cover the tested inputs and flows.

The relevant checklist items are untrusted rendering, file validation, secrets hygiene, input bounds, permissions and local data lifecycle. Discovery operates on the pages the candidate visits. Application links open on explicit user action.

## Live panel and appearance

The sidePanel permission lets Job Lens open the local review surface. Board access is granted separately. When the panel follows the active tab, it checks a temporary listing token against the visible page before reading evidence. Only an explicit save adds a board match to Jobs. The panel does not open listing links to inspect them. The workspace stores the theme override and setup choice locally. Optional preference exports include appearance. Older workspace-view preferences remain readable, and new workspace launches start on Upcoming.
