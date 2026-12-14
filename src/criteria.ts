import type { Filter } from "./core/model";
export const names = {
  target: "Target roles",
  excluded: "Excluded roles",
  location: "Location",
  workMode: "Work arrangement",
  compensation: "Compensation",
  employment: "Employment type",
  experience: "Professional experience",
  authorization: "Work authorization",
  certifications: "Certifications",
  marks: "Academic marks",
  degree: "Degrees",
  graduationYear: "Graduation year",
  cgpa: "CGPA",
  branch: "Branch or specialization",
  backlogs: "Academic backlogs",
  studentStatus: "Student eligibility",
  duration: "Internship duration",
  educationGap: "Education gaps",
  joining: "Joining availability",
  notice: "Notice period",
  shifts: "Shifts",
  relocation: "Relocation",
  agreement: "Service agreements",
};
export const questions: Record<Filter, string> = {
  educationGap:
    "What education gap is allowed, and does the limit apply to each break or the total?",
  marks: "Which percentage cutoff applies to each stage of education?",
  certifications:
    "Which certifications must be current when you apply, and are equivalents accepted?",
  authorization:
    "Which country’s work authorization is required, and can the employer sponsor a visa now or later?",
  duration: "How long is the internship and is its duration flexible?",
  joining: "What is the latest acceptable joining date?",
  notice:
    "How many days of notice will the employer accept, and is that limit negotiable?",
  shifts: "Which shifts are required, and can you choose a fixed schedule?",
  relocation: "Is relocation mandatory, and which city would you move to?",
  agreement:
    "Is there a mandatory service bond, how long does it last, and what would you owe if you left early?",
  degree: "Which degrees and specializations are accepted?",
  graduationYear: "Which graduation batches are eligible?",
  cgpa: "What minimum CGPA and grading scale apply?",
  branch: "Which branches or specializations are eligible?",
  backlogs:
    "Does the limit apply to active backlogs or also to cleared backlogs?",
  studentStatus:
    "Can current students, final-year students or graduates apply?",
  target: "What are the primary responsibilities?",
  excluded: "Which role category best describes this position?",
  location: "Can you confirm the assigned work location?",
  workMode: "What is the regular work arrangement?",
  employment: "What type of employment is offered?",
  experience:
    "How much professional experience is required, and does it need to be in a particular skill or field?",
  compensation: "Can you confirm the pay and disclose the amount?",
};
