# Evaluation rules

The pure entry point is `evaluate(profile, listing)` in `src/core/evaluate.ts`. It returns all filter results, mandatory and preferred subsets, and technical mentions. Each result names the filter, its configured mode, a stable reason code, an explanation and its source evidence. A missing fact can have an empty evidence list.

| Condition, in precedence order | Verdict |
| --- | --- |
| Any mandatory failure | Incompatible |
| Any mandatory unknown | Needs verification |
| At least one mandatory criterion and all pass | Meets requirements |
| No mandatory criteria | No mandatory requirements configured |

An ignored criterion is not applicable. Preferences and technical alignment have no weight in the mandatory verdict.

## Supported evidence

- **Pay.** Recognize scoped positive amounts, explicit paid-role language, confirmed stipends, zero pay and unpaid work. An undisclosed amount can satisfy the paid policy only. Conditional, future conversion and unrelated money phrases cannot establish current pay. Opposing paid and unpaid claims produce Unknown. Structured numeric base salary and a positive lower bound can support an amount.
- **Location.** Use structured assignment localities and explicitly labelled assignment lines. Trim whitespace and ignore case. All stated alternatives must be accepted to pass. A mix of accepted and unaccepted assignments requires verification. A company office, interview city or training city does not establish the assignment. Worldwide remote substitution requires an explicit profile opt-in and evidence of worldwide work. Geographical restrictions remain visible.
- **Roles.** Use the title or a labelled role or primary responsibility. The small alias table covers backend, full-stack, applied ML, marketing and sales. A user-entered title can match literally. Unclassified titles require verification. Technical mentions in a description do not classify the role.
- **Work arrangement and employment.** Recognize explicit on-site, hybrid and remote roles and structured TELECOMMUTE. Conflicting arrangements require verification. Normalize common employment type separators and INTERN. Users can explicitly correct a missing field.
- **Professional experience.** Compare the career total against an explicit general minimum in months or years. An explicit no-experience requirement is zero. Check each recognized single-skill minimum against the years entered for that exact skill, ignoring case and extra whitespace. Blank durations, conflicting thresholds and ambiguous alternatives need verification. A résumé skill mention supplies no duration. Required and preferred statements are evaluated separately. Employer preferences cannot cause mandatory failure.
- **Skills.** Match the bounded vocabulary plus user-entered skills using case-insensitive, punctuation-aware boundaries and longest match first. Required and preferred designations need an explicit skill-list label. Technical fit reports matched mentions and listing terms absent from the saved profile. A mention does not establish proficiency.
- **Corrections.** Preserve original publisher evidence and mark each edit as a user correction. Evaluate pay, location, work-mode and description evidence conservatively alongside edits. Editing one field cannot erase competing evidence in another. Eligibility and education remain information for the candidate to inspect.

## Benchmark-driven clarifications

- A country-only assignment leaves a city requirement Unknown. An explicit city and its country qualifier can be evaluated together; a separate possible assignment with only a country still needs verification.
- A missed, independent total-experience minimum fails even when an additional skill-specific duration is unresolved. If the total is met, the outstanding skill-specific requirement still needs verification. Conflicting floors and alternative pathways remain Unknown.
- A full-time header paired with an initial contract and possible full-time conversion requires verification of current terms. A contract can explicitly be full-time; the word “contract” alone leaves its hours open.
- A positive stipendiary figure such as “Stipend: 18,000/Month” confirms pay. Without currency it leaves the amount-disclosure policy Unknown. Zero pay, conditional wording and contrary evidence have their own outcomes.

## Extending the rules

Start with an anonymized synthetic fixture, define its configuration, status, reason code, verdict and exact source excerpt, then change the narrowest rule. Run the full matrix. For extraction changes, add an independent structured-input fixture before testing the end-to-end outcome.
