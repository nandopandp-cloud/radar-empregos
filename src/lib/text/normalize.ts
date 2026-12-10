/**
 * Text normalization used by deterministic matching (keyword coverage,
 * frequency counts). Accent- and case-insensitive, keeps symbols that matter
 * in skill names (C++, C#, Node.js, CI/CD).
 */
export function normalizeText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+#./\s-]/g, " ")
    .replace(/(?<![a-z0-9])[./-]|[./-](?![a-z0-9])/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Whole-word/phrase match on already normalized strings. */
export function containsNormalized(haystack: string, needle: string): boolean {
  if (!needle) return false;
  return ` ${haystack} `.includes(` ${needle} `);
}

export function containsAny(haystackNorm: string, terms: string[]): boolean {
  return terms.some((t) => containsNormalized(haystackNorm, normalizeText(t)));
}

export function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const trimmed = v.trim();
    const key = normalizeText(trimmed);
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function sourceDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Canonical form used to compare URLs returned by tools with URLs cited. */
export function canonicalUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    u.hash = "";
    for (const key of [...u.searchParams.keys()]) {
      if (/^utm_|^ref$|^trk|^src$/i.test(key)) u.searchParams.delete(key);
    }
    const path = u.pathname.replace(/\/+$/, "");
    return `${u.hostname.replace(/^www\./, "").toLowerCase()}${path}${u.search}`;
  } catch {
    return url.trim();
  }
}

export function extractUrls(text: string): string[] {
  return text.match(/https?:\/\/[^\s"'<>\\)\]]+/g) ?? [];
}
