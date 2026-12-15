# Job Lens design system

The review tab is an evidence worksheet for a job seeker checking one opportunity. The visual reference is the IBM/Carbon study in Awesome DESIGN.md. Its aligned rows and restrained use of color fit a tool that puts a claim beside its source.

## Hierarchy

The toolbar leads with the current match, permission or capture action. Secondary tools live in a disclosure. The review tab uses a single reading column up to 54rem wide. Keep the verdict, decisive reason and mandatory summary together. Compensation, location and work arrangement have permanent positions. Skills, preferences and questions follow. Keep each disclosure next to its criterion.

Use a white sheet on a quiet gray canvas. Use the system UI sans-serif, normal sentence case, 1.5 body leading, headings with short line lengths, and tabular figures for results. Separate rows with a single neutral rule. Buttons and inputs use 8px corners. Job summaries use 12px corners. The local lens mark is the only brand graphic.

| Purpose | Token or treatment |
| --- | --- |
| Text and secondary text | #17232a and #4e6068 |
| Primary action and disclosure | #14586b |
| Row rule | #c9d1d4 |
| Keyboard focus | 3px #216ab5 outline with 2px offset |
| State | A word and a symbol together. Pass uses a check, Fail uses a cross, Unknown uses a question mark. |
| Spacing | .5rem within controls, .75rem between actions, larger gaps between sections |

## Component behavior

The popup links to **Opportunities**. Each dashboard row shows the job title, verdict, employer, location, source, disclosed terms, rank and tracking status. **Why this rank** exposes the tie-breakers. **Track application** contains progress, closure and deletion controls. Keep the original posting and evidence worksheet accessible directly from the row.

- Short labels belong above editable fields. Values and evidence wrap at narrow widths. Preserve newlines in original excerpts.
- A missing compensation field says **Missing** in review. If the listing also lacks pay evidence, the evaluated requirement says **Unknown** and gives a verification question.
- When a description says “unpaid” and a structured field discloses pay, the compensation row shows **Unknown** and opens both sources. Edited fields expose the original value in a separate disclosure.
- Keyboard focus follows screen navigation to the heading. Use native buttons, labels, select controls and details disclosures. Announce save and error feedback through the status region.
- Limit motion to interruptible 140ms feedback. Controls work with reduced motion enabled. Keep capture progress visible while awaiting Chrome.
- Use normal document flow at increased zoom. Long engineering titles, salary figures, and evidence paragraphs wrap inside the worksheet. Native disclosure controls keep a long result scannable.

## Workspace and themes

Upcoming is the starting point. Jobs, Applications and Archive share a detail pane. At widths under 1100px details occupy the screen. Use 4px spacing increments, a 16px body and 44px primary targets. Show the role and verdict before administrative controls. Use local outline icons with text labels.

Store System, Light or Dark locally. System follows device changes. In dark mode use #10191b canvas, #182325 surfaces, #f3f7f6 text, #b4c5c6 supporting text, #80ded0 actions and #92caff focus. Use semantic CSS variables throughout. Maintain WCAG AA contrast, visible keyboard focus, forced colors, reduced motion and reflow at 320 CSS pixels. Return focus after dialogs and announce updates without moving focus.
