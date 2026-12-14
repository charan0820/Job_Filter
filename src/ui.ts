import "./style.css";
export const app = document.querySelector<HTMLElement>("#app")!;
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  cls?: string,
) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
export function notice(message: string) {
  document.querySelector("#notice")!.textContent = message;
}
export function action(
  label: string,
  run: () => void | Promise<void>,
  primary = false,
) {
  const b = el("button", label, primary ? "primary" : "");
  b.type = "button";
  b.onclick = async () => {
    b.disabled = true;
    try {
      await run();
    } catch (e) {
      notice(
        e instanceof Error ? e.message : "The action could not be completed.",
      );
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
export function screen(title: string, description: string) {
  app.oninput = app.onchange = app.onclick = null;
  app.replaceChildren();
  notice("");
  const brand = el("header");
  const icon = el("img", undefined, "mark");
  icon.src = "lens.svg";
  icon.alt = "";
  brand.append(icon, el("strong", "Job Lens"));
  const h = el("h1", title);
  h.tabIndex = -1;
  app.append(brand, h, el("p", description, "intro"));
  h.focus();
}
export function group(...nodes: HTMLElement[]) {
  const d = el("div", undefined, "actions");
  d.append(...nodes);
  return d;
}
export function label(title: string, input: HTMLElement) {
  const l = el("label");
  l.append(el("span", title), input);
  return l;
}
export function select(labels: Record<string, string>, value: string) {
  const s = el("select");
  for (const [key, title] of Object.entries(labels)) {
    const o = el("option", title);
    o.value = key;
    s.add(o);
  }
  s.value = value;
  return s;
}
export function details(title: string, ...nodes: HTMLElement[]) {
  const d = el("details");
  d.append(el("summary", title), ...nodes);
  return d;
}
export async function digest(url: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(url),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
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
