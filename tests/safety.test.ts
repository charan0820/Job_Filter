import {expect,it} from "vitest";
import {manual} from "../src/extraction";
import {screenSafety} from "../src/core/safety";

const scan=(text:string)=>screenSafety({...manual(text),corrections:{}});
it.each([
"Pay ₹500 to schedule an interview","Registration fee: INR 500","Application charges apply","Pay Rs. 200 to register","Interview fee required","Placement fee of one month","Joining charges apply","Mandatory paid training","Transfer ₹500 via UPI to book a slot"
])("flags fees · %s",text=>expect(scan(text)[0]).toMatchObject({category:"fee",severity:"urgent"}));
it.each(["Refundable security deposit required","Equipment deposit: ₹300","Deposit of INR 4000","Laptop deposit applies","Caution money required"])("flags deposits · %s",text=>expect(scan(text)[0].category).toBe("deposit"));
it.each(["Early-exit penalty of ₹1 lakh","Repay training costs upon resignation","Pay INR 5000 on leaving","Bond breach penalty"])("flags repayments · %s",text=>expect(scan(text)[0]).toMatchObject({category:"repayment",severity:"caution"}));
it.each(["No registration fee","We never charge recruitment fees","The employer reimburses training expenses","Salary via direct deposit","Two-year service agreement","Application fees are waived","No security deposit required","Training paid by the employer","We cover application fees"])("ignores · %s",text=>expect(scan(text)).toEqual([]));
it("groups duplicate evidence and separates contradictory clauses",()=>{
 const findings=scan("No registration fee, but security deposit required.\nSecurity deposit required.\nSecurity deposit required.");
 expect(findings).toHaveLength(1);
 expect(findings[0].evidence.length).toBeLessThanOrEqual(2);
});
