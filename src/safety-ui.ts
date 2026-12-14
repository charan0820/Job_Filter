import { el, details, action, group } from "./ui";
import type { SafetyFinding } from "./core/safety";
import { linkHint, linkRisk } from "./core/safety-links";

export function safetyPanel(findings: SafetyFinding[], compact = false) {
  const box = el("section", undefined, "safety");
  if (!compact) box.append(el("h2", "Job safety"));
  if (!findings.length) {
    if (!compact)
      box.append(
        el("p", "No safety warning signs identified in the captured listing."),
      );
    else box.hidden = true;
  }
  for (const f of findings) {
    const title =
      (f.severity === "urgent" ? "Urgent" : "Caution") + " · " + f.explanation;
    const row = details(
      title,
      el("p", f.action),
      ...f.evidence.map((e) =>
        el(
          "blockquote",
          (e.source === "user_correction" ? "Your correction · " : "") +
            e.excerpt,
        ),
      ),
    );
    row.className = f.severity;
    row.open = !compact && f.severity === "urgent";
    box.append(row);
  }
  return box;
}

export function externalLink(
  text: string,
  url: string,
  findings: SafetyFinding[],
) {
  const hint = linkHint(url);
  if (!hint || hint.credentials) return el("span", "Invalid destination");
  const risk = linkRisk(hint);
  const urgent = findings.find((f) => f.severity === "urgent");
  if (!risk && !urgent) {
    const a = el("a", text);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }
  return action(text, () => {
    const dialog = el("dialog");
    dialog.setAttribute("aria-label", "Check destination");
    const cancel = action("Cancel", () => dialog.close());
    cancel.autofocus = true;
    dialog.append(
      el("h2", "Check destination"),
      el("strong", new URL(url).host),
      ...[...new Set([risk?.reason, urgent?.explanation])]
        .filter(Boolean)
        .map((reason) => el("p", reason)),
      group(
        cancel,
        action("Continue", async () => {
          await chrome.tabs.create({ url });
          dialog.close();
        }),
      ),
    );
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  });
}
