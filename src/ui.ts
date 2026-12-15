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
    if (b.getAttribute("aria-busy") === "true") return;
    b.setAttribute("aria-busy", "true");
    try {
      await run();
    } catch (e) {
      notice(
        e instanceof Error ? e.message : "The action could not be completed.",
      );
    } finally {
      b.removeAttribute("aria-busy");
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
export { names } from "./criteria";
const scheme = matchMedia("(prefers-color-scheme: dark)");
let preference = "system";
function theme(value: unknown) {
  preference = value === "dark" || value === "light" ? value : "system";
  document.documentElement.dataset.scheme =
    preference === "system" ? (scheme.matches ? "dark" : "light") : preference;
}
theme("system");
scheme.onchange = () => theme(preference);
void chrome.storage.local.get("theme").then((p) => theme(p.theme));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.theme) theme(changes.theme.newValue);
});
export function appearance() {
  const choice = select(
    { system: "Use device theme", light: "Light", dark: "Dark" },
    preference,
  );
  choice.setAttribute("aria-label", "Appearance");
  choice.onchange = () =>
    void chrome.storage.local
      .set({ theme: choice.value })
      .catch(() => notice("Could not save appearance."));
  return label("Appearance", choice);
}
if (!document.body.classList.contains("popup")) {
  const skip = el("a", "Skip to content", "skip");
  skip.href = "#app";
  skip.onclick = (e) => {
    e.preventDefault();
    app.querySelector("h1")?.focus();
  };
  document.body.prepend(skip);
}
document.addEventListener(
  "invalid",
  (event) => {
    const control = event.target;
    if (!(
      control instanceof HTMLInputElement ||
      control instanceof HTMLTextAreaElement ||
      control instanceof HTMLSelectElement
    ))
      return;
    const error = el("small", control.validationMessage, "warning");
    error.id = "error-" + crypto.randomUUID();
    const previous = control.getAttribute("aria-errormessage");
    if (previous) document.getElementById(previous)?.remove();
    control.setAttribute("aria-invalid", "true");
    control.setAttribute("aria-errormessage", error.id);
    control.after(error);
    control.addEventListener(
      "input",
      () => {
        control.removeAttribute("aria-invalid");
        control.removeAttribute("aria-errormessage");
        error.remove();
      },
      { once: true },
    );
  },
  true,
);
