# Proposed 20-listing benchmark

The first real-listing run used commit `06b64ea` on 8 December 2026. [Read the results and 20-case ledger](benchmarks/2026-12-08/README.md). The protocol below describes how to repeat the evaluation.

Select four legitimately accessible listings each from LinkedIn Jobs, Indeed, Naukri, internship platforms and employer career sites using different recruitment systems. Open them manually. Record substitutions when access is unavailable. Use several profiles, including the Hyderabad internship candidate, an on-site full-time candidate in another city and a remote candidate with distinct required and preferred filters.

Cover explicit matches, missing and unpaid compensation, multiple assignments, geographic restrictions, misleading titles, excluded roles with technical keywords, inconsistent claims, varied JSON-LD shapes and manual fallback. Use anonymous listing IDs. Preserve only the evidence required to assess the outcome.

1. **Label before evaluating.** Record the disclosed employer, title, location, work mode, compensation, expected per-filter states, overall verdict and exact evidence. Mark ambiguous information Unknown. Freeze the profile and labels before inspecting predictions.
2. **Evaluate extraction.** Run normal capture. Record chosen or ambiguous listing, method, extracted fields, missing fields and necessary corrections. Check whether the candidate was directed to the right listing.
3. **Evaluate matching independently.** Feed the manually labelled normalized fields and exact evidence directly to the pure matcher. Record per-filter predictions, explanations and verdict.
4. **Evaluate the full workflow.** Run the same profile on the actual capture. Attribute differences to extraction, normalization, matching, evidence attribution, presentation or multiple stages.

Use one row per listing/profile pair with listing ID, platform, profile ID, capture method, original and corrected fields, expected statuses, matcher-only statuses, end-to-end statuses and verdict, evidence correctness, error class and reviewer notes.

Report counts and rates for correct and wrong-listing captures, field-level extraction, fallback success, correction frequency, unknown handling, correct resolved passes and failures, overall verdicts and evidence correctness. Report false failures separately. Define a hard false pass as predicted Pass against a reference Fail or Unknown. Report the count divided by **all reference Fail or Unknown cases** and by **all predicted Pass cases**. Mark an empty denominator unavailable. The initial target is zero hard false passes in this sample. Keep the resolution counts alongside that target to reveal overly cautious rules.
