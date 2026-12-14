import type {NormalizedListing, Source} from "./model";
import {readableDescription} from "../extraction";

type Severity = "urgent" | "caution";
type Category = "fee" | "deposit" | "repayment" | "sensitive" | "pay" | "link";
export interface SafetyFinding {
  category: Category;
  severity: Severity;
  explanation:string;
  action:string;
  evidence: {source:Source; excerpt:string}[];
}

function excerpt(text:string) {
  return text.replace(/(?:https?:\/\/|www\.)\S+/gi,"[link]")
    .replace(/\S+@\S+/g,"[address]")
    .replace(/\b(?:otp|password|passcode|pin|cvv|account number|aadhaar|pan)\b\s*(?::|=|is)\s*\S+/gi,"[private value]")
    .replace(/\b(?:[A-Z]{5}\d{4}[A-Z]|(?:\d[ -]?){6,})\b/gi,"[private value]")
    .slice(0,240);
}

export function screenSafety(listing:NormalizedListing) {
  const findings:SafetyFinding[]=[];
  function flag(category:Category,severity:Severity,explanation:string,action:string,source:Source,text:string) {
    let finding=findings.find(f=>f.explanation===explanation);
    if(!finding){
      finding={category,severity,explanation,action,evidence:[]};
      findings.push(finding);
    }
    const quote=excerpt(text);
    if(finding.evidence.length<4 && !finding.evidence.some(e=>e.source===source && e.excerpt===quote))
      finding.evidence.push({source,excerpt:quote});
  }
  const evidence = listing.evidence.map(e=>({source:e.source,text:e.field==="description" && e.source==="json_ld"?readableDescription(e.excerpt):e.excerpt}));
  for(const value of Object.values(listing.corrections)) if(value) evidence.push({source:"user_correction",text:value});
  for(const {source,text} of evidence){
    for(const raw of text.split(/[\r\n;]+|(?<=[.!?])(?<!rs\.)\s+|,?\s+(?:but|however)\s+/i)){
      const line=raw.trim();
      if(!line) continue;
      const t=line.toLowerCase().replace(/\s+/g," ");
      const money=/₹|\$|\b(?:inr|rs\.?)\s*\d|\d\s*(?:rupees|lakh|lakhs)\b/.test(t);
      const disclaimer=/\b(?:never|do not|don’t|don't|not required to|no need to|without|free of charge|beware of|avoid)\b.{0,50}\b(?:pay|charge|fees?|deposit|payment|money|ask|collect)\b|\bno (?:\w+ ){0,4}(?:fees?|charges?|deposits?|payments?)\b|\b(?:fee|charge|deposit|payment)s? (?:is |are )?(?:not required|waived|not applicable|nil|zero|free)\b/.test(t);
      const benefit=/\b(?:company|employer|we) (?:will |shall )?(?:pay|pays|cover|covers|reimburse|reimburses|provide|provides|bear|bears)\b|\b(?:paid by (?:us|the company|the employer)|reimbursed by (?:us|the employer|the company)|direct deposit|salary deposit)\b/.test(t);
      if(!disclaimer && !benefit){
        if(/\b(?:security|refundable|equipment|training|laptop|joining|caution|cash) (?:money|deposit)\b|\bdeposit (?:of |:)?.{0,6}(?:₹|rs\.?|inr|\$)\s*\d/.test(t))
          flag("deposit","urgent","An upfront deposit is requested.","Verify the employer independently before transferring money, even if a refund is promised.",source,line);
        else if(/\b(?:registration|recruitment|interview|processing|training|application|placement|onboarding|verification|joining|administrative|background check|refundable) (?:fees?|charges?|payment)\b|\bmandatory paid training\b/.test(t) ||
          (money && /\b(?:pay|transfer|send|remit)\b.{0,65}\b(?:apply|interview|register|joining|selection|shortlist|training|job offer|slot|upi)\b/.test(t)))
          flag("fee","urgent","The listing mentions an applicant payment.","Confirm the hiring process through the employer’s official contact before paying.",source,line);
        if(/\b(?:early[- ]exit|bond breach|resignation|early termination|leaving) (?:charges?|penalt(?:y|ies)|fees?)\b|\b(?:repay|reimburse|refund) (?:the )?training (?:fees?|costs?|expenses?)\b|\b(?:penalty|pay|repay|recoverable)\b.{0,70}\b(?:leaving|resign|leave early|breaking the bond|breach)\b/.test(t))
          flag("repayment","caution","Leaving early may trigger repayment.","Ask for the amount, repayment period and written exit conditions.",source,line);
      }
    }
  }
  return findings.sort((a,b)=>Number(b.severity==="urgent")-Number(a.severity==="urgent"));
}
