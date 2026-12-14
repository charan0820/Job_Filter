export interface LinkHint {
  origin: string;
  displayed?: string;
  credentials?: boolean;
}

export function linkHint(value: string): LinkHint | undefined {
  if (value.length > 4096) return;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return;
    return {
      origin: url.origin,
      credentials: !!(url.username || url.password),
    };
  } catch {
    return;
  }
}

// Only origins and a possible displayed hostname leave the board reader.
export function boardLinks(input: unknown): LinkHint[] {
  if (!Array.isArray(input)) return [];
  const links: LinkHint[] = [];
  for (const item of input.slice(0, 30)) {
    if (typeof item?.origin !== "string") continue;
    const hint = linkHint(item.origin);
    if (!hint) continue;
    hint.credentials ||= item.credentials === true;
    if (
      typeof item.displayed === "string" &&
      /^[a-z0-9.-]{1,253}$/i.test(item.displayed)
    )
      hint.displayed = item.displayed.toLowerCase();
    links.push(hint);
  }
  return links;
}

export function linkRisk(hint: LinkHint) {
  const url = new URL(hint.origin);
  const host = url.hostname.replace(/^www\./, "");
  const display = hint.displayed?.replace(/^www\./, "");
  if (hint.credentials)
    return {
      severity: "urgent",
      reason: "The link contains embedded credentials.",
    } as const;
  if (display && display !== host)
    return {
      severity: "urgent",
      reason: "The displayed domain differs from the destination.",
    } as const;
  if (/(?:^|\.)(?:linkedin|indeed|naukri|unstop|internshala)\.com\./.test(host))
    return {
      severity: "urgent",
      reason: "The hostname embeds a job board domain under another site.",
    } as const;
  if (
    /^(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|shorturl\.at|cutt\.ly|rb\.gy|ow\.ly|lnkd\.in|buff\.ly|tiny\.cc)$/.test(
      host,
    )
  )
    return {
      severity: "caution",
      reason: "A shortened link hides the final destination.",
    } as const;
  if (host === "127.0.0.1" && url.port === "41739") return;
  if (/(?:^|\.)xn--|^\d+\.\d+\.\d+\.\d+$|^\[/.test(host))
    return {
      severity: "caution",
      reason: "The destination uses an encoded domain or a numeric address.",
    } as const;
  if (url.protocol === "http:")
    return {
      severity: "caution",
      reason: "The destination uses HTTP without encryption.",
    } as const;
}
