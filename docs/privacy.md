# Privacy and security

The extension uses activeTab for a user-initiated grant, scripting for a one-shot top-frame snapshot, and storage for a versioned local profile. It has no host permissions, background worker, content-script registration, web-accessible resources, external messaging, cloud sync, or runtime service dependencies.

The popup binds capture to the originating tab ID and SHA-256 digest of the page URL. The review tab removes the routing fragment immediately and checks the granted tab before capture. The snapshot verifies the address again. Listing and profile contents do not travel in the URL. The address checks detect navigation to another URL. A dynamic site can still change its listing without changing its URL, so the candidate reviews the captured fields.

Only a validated saved profile enters chrome.storage.local. Profile deletion removes the profile key. Review drafts, corrections, résumé suggestions and results live in interface memory. Switching tabs preserves the open worksheet. Closing or refreshing it discards the worksheet. Accepted résumé mentions join the editable profile draft and persist only on Save. Inputs for résumé text and files are cleared after processing or dismissal. Ordinary memory cleanup is subject to the browser's garbage collector.

JSON-LD is parsed as data. Plain-text descriptions and evidence are rendered with DOM text APIs. The manifest blocks outbound connections and remote scripts. Extension code does not log user inputs. The website may make its own requests independently.

## Bounds and failure handling

- A snapshot accepts at most 48 JSON-LD elements, 256,000 structured-data characters, 5,000 traversal nodes, and 20 distinct postings. A single field is limited to 64,000 characters and a posting to 256 structured evidence entries.
- Manual text, selection and pasted résumé input are limited to 64,000 characters. The local reader accepts UTF-8 .txt up to 64,000 bytes and .pdf or .docx up to 5 MiB. Text-based PDFs are limited to 40 pages. Word import reads body text (including tables) with a 2 MiB decompression limit per parsed XML part. Extracted text is limited to 64,000 characters. The readers process local bytes and do not render the document or perform OCR. Unsupported or malformed files leave saved data intact.
- Each profile list allows 100 entries of up to 100 characters each. Storage parsing allowlists known fields. A malformed or newer schema can be reviewed and replaced or cleared explicitly.
- Inaccessible pages, changed tabs, ambiguous records and oversized data offer selected text or manual input as appropriate. Cross-origin frames are outside the snapshot.

## Verification

The isolated browser test inspects stored keys, accepted and rejected résumé suggestions, the absence of a raw résumé marker in storage and captured console output, and profile deletion. It monitors HTTP(S) requests originating in extension frames and checks for page errors. Unit tests cover bounded parsing, inert display text, irrelevant structured properties and imperative text in a listing. These checks cover the tested inputs and flows.

The relevant checklist items are untrusted rendering, file validation, secrets hygiene, input bounds, permissions and data lifecycle. The extension has no account, administrator, payments, database, API key or executable AI prompt surface.
