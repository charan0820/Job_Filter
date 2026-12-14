import type { NormalizedListing, Source } from "./model";
import { readableDescription } from "../extraction";
import { boardLinks, linkHint, linkRisk, type LinkHint } from "./safety-links";

type Severity = "urgent" | "caution";
type Category = "fee" | "deposit" | "repayment" | "sensitive" | "pay" | "link";
export interface SafetyFinding {
  category: Category;
  severity: Severity;
  explanation: string;
  action: string;
  evidence: { source: Source; excerpt: string }[];
}

function excerpt(text: string) {
  return text
    .replace(
      /(?:https?:\/\/|www\.|\b[\w.-]{1,150}\.[a-z]{2,12}\/)\S+/gi,
      "[link]",
    )
    .replace(/\S{1,150}@\S+/g, "[address]")
    .replace(
      /\b(?:otp|password|passcode|pin|cvv|one[- ]time (?:password|code)|account number|aadhaar|aadhar|pan|passport|ifsc)\b(?:\s*(?::|=|is)\s*|\s+)\S+/gi,
      "[private value]",
    )
    .replace(/\b(?:[A-Z]{5}\d{4}[A-Z]|(?:\d[ -]?){6,})\b/gi, "[private value]")
    .slice(0, 240);
}

export function screenSafety(listing: NormalizedListing) {
  const findings: SafetyFinding[] = [];
  function flag(
    category: Category,
    severity: Severity,
    explanation: string,
    action: string,
    source: Source,
    text: string,
  ) {
    let finding = findings.find((f) => f.explanation === explanation);
    if (!finding) {
      finding = { category, severity, explanation, action, evidence: [] };
      findings.push(finding);
    }
    const quote =
      category === "sensitive" || category === "link" ? text : excerpt(text);
    if (
      finding.evidence.length < 4 &&
      !finding.evidence.some((e) => e.source === source && e.excerpt === quote)
    )
      finding.evidence.push({ source, excerpt: quote });
  }
  const evidence = listing.evidence.map((e) => ({
    source: e.source,
    text:
      e.field === "description" && e.source === "json_ld"
        ? readableDescription(e.excerpt)
        : e.excerpt,
  }));
  for (const value of Object.values(listing.corrections))
    if (value) evidence.push({ source: "user_correction", text: value });
  function inspect(hint: LinkHint | undefined, source: Source) {
    if (!hint) return;
    const risk = linkRisk(hint);
    if (risk)
      flag(
        "link",
        risk.severity,
        risk.reason,
        "Check the destination against the employer’s official careers site.",
        source,
        (hint.displayed ? hint.displayed + " → " : "") +
          new URL(hint.origin).host,
      );
  }
  const anchors = boardLinks(listing.links);
  for (const hint of anchors) inspect(hint, listing.source);
  for (const url of [listing.url, listing.apply])
    if (url) inspect(linkHint(url), listing.source);
  let guaranteed: { source: Source; line: string } | undefined;
  let variable: { source: Source; line: string } | undefined;
  for (const { source, text } of evidence) {
    for (const match of text.matchAll(
      /\b(?:https?:\/\/|www\.|(?:bit\.ly|tinyurl\.com|t\.co|lnkd\.in)\/)[^\s<>"']+/gi,
    )) {
      const value = match[0].replace(/[.,;!)]+$/, "");
      inspect(
        linkHint(/^https?:/i.test(value) ? value : "https://" + value),
        source,
      );
    }
    for (const raw of text.split(
      /[\r\n;]+|(?<=[.!?])(?<!rs\.)\s+|\b(?:but|however)\s+/i,
    )) {
      const line = raw.trim();
      if (!line) continue;
      const t = line.toLowerCase().replace(/\s+/g, " ");
      const money =
        /₹|\$|\b(?:inr|rs\.?)\s*\d|\d\s*(?:rupees|lakh|lakhs)\b/.test(t);
      const request =
        /\b(?:share|provide|enter|send|submit|upload|disclose|give|forward|email|bring|verify|required|mandatory|whatsapp|dm|attach)\b/i.exec(
          line,
        );
      const warning =
        /\b(?:never|do not|don't|don’t|not required|will not|won't|avoid|beware|no need|not mandatory)\b/.test(
          t,
        );
      if (
        request &&
        !warning &&
        !/\b(?:password|otp) (?:management|authentication|reset|security|integration) (?:skills|experience|systems?)\b/.test(
          t,
        )
      ) {
        const secret =
          /\b(?:otp|one[- ]time (?:password|code)|password|passcode|cvv|upi pin|atm pin|banking pin|bank login|banking credentials|bank credentials|credit card details|debit card details)\b/i.exec(
            line,
          );
        const identity =
          /\b(?:aadhaar|aadhar|pan(?![- ]india)(?: card)?|passport|bank (?:details|account)|account number|ifsc|national id)\b/i.exec(
            line,
          );
        const afterHiring =
          /\b(?:after (?:hiring|selection|joining|the offer)|during onboarding|on joining|after you join|for payroll|post[- ]offer)\b/.test(
            t,
          );
        if (secret || (identity && !afterHiring)) {
          const target = (secret ?? identity)!;
          const verb = request[0];
          flag(
            "sensitive",
            secret ? "urgent" : "caution",
            secret
              ? "The listing requests a private credential."
              : "The listing requests personal documents or banking information.",
            "Verify the request through an official employer channel. Keep passwords, PINs and one-time codes private.",
            source,
            line.indexOf(verb) < target.index
              ? verb + " … " + target[0]
              : target[0] + " … " + verb,
          );
        }
      }
      const assured =
        /\b(?:guaranteed|assured|fixed|guarantee)\b/.test(t) &&
        !/\b(?:no|not|without|isn't)\b/.test(t) &&
        /\b(?:salary|pay|income|stipend|earnings|base|compensation)\b/.test(t);
      if (assured) guaranteed = { source, line };
      if (
        /\b(?:commission[- ]only|only commission|no (?:fixed|base|guaranteed) (?:salary|pay|stipend)|unpaid|100% performance[- ]based)\b/.test(
          t,
        ) &&
        !/\b(?:not unpaid|not commission|previously|formerly)\b/.test(t)
      )
        variable = { source, line };
      if (
        (assured &&
          /\b(?:income|earnings|up to|without (?:any )?work|per day|daily|no experience|no effort)\b/.test(
            t,
          )) ||
        (/\b(?:salary|stipend|pay)\b/.test(t) &&
          money &&
          /\b(?:commission[- ]only|only commission|not guaranteed|entirely performance[- ]based)\b/.test(
            t,
          ))
      )
        flag(
          "pay",
          "caution",
          "The advertised earnings need verification.",
          "Ask what amount is guaranteed before incentives, targets or commissions.",
          source,
          line,
        );
      const disclaimer =
        /\b(?:never|do not|don’t|don't|not required to|no need to|without|free of charge|beware of|avoid)\b.{0,50}\b(?:pay|charge|fees?|deposit|payment|money|ask|collect)\b|\bno (?:\w+ ){0,4}(?:fees?|charges?|deposits?|payments?)\b|\b(?:fee|charge|deposit|payment)s?[: ]+(?:is |are )?(?:not required|waived|not applicable|nil|zero|free|none|₹?\s*0(?![\d.]))\b/.test(
          t,
        );
      const benefit =
        /\b(?:company|employer|we) (?:will |shall )?(?:pay|pays|cover|covers|reimburse|reimburses|provide|provides|bear|bears)\b|\b(?:paid by (?:us|the company|the employer)|reimbursed by (?:us|the employer|the company)|direct deposit|salary deposit)\b/.test(
          t,
        );
      if (!disclaimer && !benefit) {
        if (
          /\b(?:security|refundable|equipment|training|laptop|joining|caution|cash) (?:money|deposit)\b|\bdeposit (?:of |:)?.{0,6}(?:₹|rs\.?|inr|\$)\s*\d/.test(
            t,
          )
        )
          flag(
            "deposit",
            "urgent",
            "An upfront deposit is requested.",
            "Verify the employer independently before transferring money, even if a refund is promised.",
            source,
            line,
          );
        if (
          !/\b(?:repay|reimburse|refund) (?:the )?training fees?\b/.test(t) &&
          (/\b(?:registration|recruitment|interview|processing|training|application|placement|onboarding|verification|joining|administrative|background check|refundable) (?:fees?|charges?|payment)\b|\bmandatory paid training\b/.test(
            t,
          ) ||
            (money &&
              /\b(?:pay|transfer|send|remit)\b.{0,65}\b(?:apply|interview|register|joining|selection|shortlist|training|job offer|slot|upi)\b/.test(
                t,
              )))
        )
          flag(
            "fee",
            "urgent",
            "The listing mentions an applicant payment.",
            "Confirm the hiring process through the employer’s official contact before paying.",
            source,
            line,
          );
        if (
          /\b(?:early[- ]exit|bond breach|resignation|early termination|leaving) (?:charges?|penalt(?:y|ies)|fees?)\b|\b(?:repay|reimburse|refund) (?:the )?training (?:fees?|costs?|expenses?)\b|\b(?:penalty|pay|repay|recoverable)\b.{0,70}\b(?:leaving|resign|leave early|breaking the bond|breach)\b/.test(
            t,
          )
        )
          flag(
            "repayment",
            "caution",
            "Leaving early may trigger repayment.",
            "Ask for the amount, repayment period and written exit conditions.",
            source,
            line,
          );
      }
    }
  }
  if (guaranteed && variable)
    for (const item of [guaranteed, variable])
      flag(
        "pay",
        "caution",
        "The listing gives conflicting information about guaranteed compensation.",
        "Request a written breakdown of fixed and variable pay.",
        item.source,
        item.line,
      );
  if (findings.some((f) => f.category !== "link")) {
    for (const { text, source } of [
      ...evidence,
      ...anchors.map((h) => ({ source: listing.source, text: h.origin })),
    ]) {
      const contact =
        /\b(?:whatsapp|telegram|wa\.me|t\.me|forms\.gle|docs\.google\.com\/forms)\b/i.exec(
          text,
        );
      if (contact)
        flag(
          "link",
          "caution",
          "External messaging or a form appears alongside another warning.",
          "Confirm the contact method through an official hiring channel.",
          source,
          contact[0],
        );
    }
  }
  return findings.sort(
    (a, b) => Number(b.severity === "urgent") - Number(a.severity === "urgent"),
  );
}
