import { containsAny, normalizeText } from "@/lib/text/normalize";

/** Minimal listing shape needed for aggregation. */
export type ListingForAggregation = {
  id: string;
  title: string;
  country: string | null;
  requiredRequirements: string[];
  desiredRequirements: string[];
  hardSkills: string[];
  softSkills: string[];
  tools: string[];
  methodologies: string[];
  responsibilities: string[];
  languagesRequired: string[];
};

export type KeywordCategory =
  | "hard_skill"
  | "soft_skill"
  | "tool"
  | "methodology"
  | "responsibility"
  | "language";

export type KeywordCluster = {
  canonical: string;
  aliases: string[];
  category: KeywordCategory;
};

export type KeywordStat = KeywordCluster & {
  /** Listings mentioning the term anywhere in the extracted fields. */
  listingCount: number;
  /** Listings where it appears among mandatory requirements. */
  requiredCount: number;
  /** Listings where it appears among desirable requirements. */
  desiredCount: number;
  /** listingCount / sampleSize, 0..1 */
  frequency: number;
  listingIds: string[];
};

export type TitleGroup = { canonical: string; titles: string[]; rationale: string };
export type TitleStat = TitleGroup & { listingCount: number; frequency: number };

function listingText(l: ListingForAggregation): string {
  return normalizeText(
    [
      l.title,
      ...l.requiredRequirements,
      ...l.desiredRequirements,
      ...l.hardSkills,
      ...l.softSkills,
      ...l.tools,
      ...l.methodologies,
      ...l.responsibilities,
      ...l.languagesRequired,
    ].join(" \n "),
  );
}

/**
 * Frequencies are computed here, deterministically, from the extracted
 * listings. The AI only groups synonyms (clusters); it never supplies counts.
 */
export function aggregateKeywords(
  listings: ListingForAggregation[],
  clusters: KeywordCluster[],
): KeywordStat[] {
  const sample = listings.length;
  const prepared = listings.map((l) => ({
    l,
    all: listingText(l),
    required: normalizeText(l.requiredRequirements.join(" \n ")),
    desired: normalizeText(l.desiredRequirements.join(" \n ")),
  }));

  const stats: KeywordStat[] = clusters.map((c) => {
    const terms = [c.canonical, ...c.aliases];
    const ids: string[] = [];
    let required = 0;
    let desired = 0;
    for (const p of prepared) {
      if (!containsAny(p.all, terms)) continue;
      ids.push(p.l.id);
      if (containsAny(p.required, terms)) required++;
      else if (containsAny(p.desired, terms)) desired++;
    }
    return {
      ...c,
      listingCount: ids.length,
      requiredCount: required,
      desiredCount: desired,
      frequency: sample ? ids.length / sample : 0,
      listingIds: ids,
    };
  });

  return stats
    .filter((s) => s.listingCount > 0)
    .sort(
      (a, b) =>
        b.listingCount - a.listingCount ||
        b.requiredCount - a.requiredCount ||
        a.canonical.localeCompare(b.canonical),
    );
}

export function aggregateTitles(
  listings: ListingForAggregation[],
  groups: TitleGroup[],
): TitleStat[] {
  const sample = listings.length;
  return groups
    .map((g) => {
      const titles = g.titles.map(normalizeText);
      const count = listings.filter((l) =>
        titles.includes(normalizeText(l.title)),
      ).length;
      return { ...g, listingCount: count, frequency: sample ? count / sample : 0 };
    })
    .filter((g) => g.listingCount > 0)
    .sort((a, b) => b.listingCount - a.listingCount);
}

/** Classifies a keyword as mandatory when it is required in at least half of
 *  the listings that mention it. */
export function isMostlyRequired(stat: KeywordStat): boolean {
  return stat.listingCount > 0 && stat.requiredCount / stat.listingCount >= 0.5;
}
