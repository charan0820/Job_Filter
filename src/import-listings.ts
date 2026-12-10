import { manual, readableDescription } from "./extraction";
import { MAX_TEXT, plainRecord } from "./core/model";

export function boardUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return;
  const host = url.hostname.replace(/^(www|in)\./, "");
  const path = url.pathname;
  if (
    host === "indeed.com" &&
    /^\/(?:viewjob|m\/viewjob|rc\/clk|pagead\/clk)\/?$/.test(path)
  ) {
    const keys = url.searchParams.getAll("jk");
    if (keys.length === 1 && /^[a-f0-9]{16}$/i.test(keys[0]))
      return url.origin + "/viewjob?jk=" + keys[0];
  }
  if (["unstop.com", "www.unstop.com"].includes(url.hostname)) {
    const posting =
      /^(\/(?:jobs|internships)\/[a-z0-9_-]+-\d+)(?:\/amp)?\/?$/i.exec(path);
    if (posting) return "https://unstop.com" + posting[1];
  }
  if (host === "linkedin.com") {
    const id = /^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/.exec(path)?.[1];
    if (id) return "https://www.linkedin.com/jobs/view/" + id + "/";
  }
  if (
    (host === "naukri.com" && /^\/job-listings-[^/]+/i.test(path)) ||
    (host === "internshala.com" &&
      /^\/(?:job|internship)\/detail\/[^/]+/i.test(path))
  )
    return url.origin + path;
}

export function copiedCards(html: string) {
  if (!html || html.length > 2000000) return "";
  // Template contents are inert. Only plain text and validated posting links leave the template.
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  root
    .querySelectorAll("script,style,iframe,svg,object,form")
    .forEach((n) => n.remove());
  const cards = new Map<string, string>();
  for (const link of root.querySelectorAll("a[href]")) {
    const url = boardUrl(link.getAttribute("href")!);
    const title = (
      link.querySelector("h2,h3,[data-testid='job-title']") ?? link
    ).textContent
      ?.trim()
      .replace(/\s+/g, " ");
    if (!url || !title || cards.has(url)) continue;
    const card =
      link.closest(
        "article,li,[data-job-id],.individual_internship,.srp-jobtuple-wrapper,.job_seen_beacon,[data-testid='job-card'],[data-opportunity-id]",
      ) ?? (link.querySelector("h2,h3") ? link : null);
    if (
      !card ||
      Array.from(card.querySelectorAll("a[href]")).some((a) => {
        const other = boardUrl(a.getAttribute("href")!);
        return other && other !== url;
      })
    )
      return "";
    const copy = card.cloneNode(true) as Element;
    const fields: string[] = [];
    for (const [label, selector] of [
      [
        "Company",
        "[data-testid='company-name'],[data-field='company'],.companyName",
      ],
      [
        "Location",
        "[data-testid='text-location'],[data-field='location'],.companyLocation",
      ],
    ]) {
      const nodes = copy.querySelectorAll(selector);
      if (nodes.length !== 1) continue;
      const value = nodes[0].textContent?.trim().replace(/\s+/g, " ");
      if (value && !/^(?:company|location):/i.test(value)) {
        fields.push(label + ": " + value);
        nodes[0].remove();
      }
    }
    for (const node of copy.querySelectorAll("div,p,br,li,h2,h3,h4,span,a")) {
      node.before("\n");
      node.after("\n");
    }
    const text = copy.textContent
      ?.split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && line !== title)
      .join("\n");
    cards.set(url, ["Title: " + title, url, ...fields, text].join("\n"));
    if (cards.size > 50) return "";
  }
  return [...cards.values()].join("\n---\n");
}

export function splitListings(text: string) {
  if (!text.trim() || text.length > 500000)
    throw Error("Paste up to 500,000 characters of listings.");
  const blocks = text
    .trim()
    .split(/^[ \t]*---+[ \t]*\r?$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!blocks.length) throw Error("Add a listing before previewing.");
  if (blocks.length > 50) throw Error("Preview up to 50 listings at a time.");
  return blocks.map((block) => {
    const lines = block.split(/\r?\n/);
    const urls = lines
      .map((line) => line.trim().replace(/^URL:\s*/i, ""))
      .filter((s) => /^https?:\/\/\S+$/i.test(s));
    if (
      lines.some(
        (line) =>
          /^\s*URL:/i.test(line) &&
          !/^URL:\s*https?:\/\/\S+$/i.test(line.trim()),
      )
    )
      throw Error("Enter a complete HTTP or HTTPS posting URL.");
    const unique = [
      ...new Set(
        urls.map((url) => {
          if (url.length > 4096 || !URL.canParse(url))
            throw Error(
              "Check the posting URL and keep it under 4,097 characters.",
            );
          const address = new URL(url);
          if (address.username || address.password)
            throw Error("Remove credentials from the posting URL.");
          return boardUrl(url) ?? address.href;
        }),
      ),
    ];
    if (unique.length > 1)
      throw Error(
        "Separate each job with --- on its own line. One block contains multiple posting links.",
      );
    const body = lines
      .filter((line) => !urls.includes(line.trim().replace(/^URL:\s*/i, "")))
      .join("\n")
      .trim();
    return { capture: manual(body), url: unique[0] ?? "" };
  });
}

export function remoteFeed(data: unknown) {
  if (!Array.isArray(data)) throw Error("Expected a Remote OK jobs feed.");
  const blocks: string[] = [];
  for (const item of data) {
    if (
      !plainRecord(item) ||
      typeof item.position !== "string" ||
      typeof item.url !== "string" ||
      !/^https:\/\/remoteok\.com\/remote-jobs\/[\w-]+\/?$/i.test(item.url)
    )
      continue;
    const singleLine = (s: string) => s.replace(/\s+/g, " ").trim();
    if (!singleLine(item.position)) continue;
    const lines = [
      "Title: " + singleLine(item.position),
      new URL(item.url).href,
      "Work mode: remote",
    ];
    if (typeof item.company === "string")
      lines.push("Company: " + singleLine(item.company));
    if (typeof item.location === "string" && item.location)
      lines.push("Location: " + singleLine(item.location));
    if (typeof item.description === "string")
      lines.push(
        readableDescription(item.description).replace(
          /https?:\/\/\S+/gi,
          "[link]",
        ),
      );
    const block = lines
      .join("\n")
      .replace(/^[ \t]*---+[ \t]*\r?$/gm, "")
      .trim();
    if (block.length <= MAX_TEXT) blocks.push(block);
  }
  return blocks;
}
