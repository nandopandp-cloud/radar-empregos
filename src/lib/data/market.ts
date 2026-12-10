import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { MarketContext } from "@/lib/ai/context";
import type { KeywordInsightData } from "@/lib/ai/flows/market";
import { db } from "@/lib/db";
import { jobSearches, marketInsights } from "@/lib/db/schema";
import type { KeywordStat, TitleStat } from "@/lib/scoring/market";
import { normalizeText, uniqueStrings } from "@/lib/text/normalize";

export async function listCompletedSearches(userId: string) {
  return db
    .select()
    .from(jobSearches)
    .where(and(eq(jobSearches.userId, userId), eq(jobSearches.status, "completed")))
    .orderBy(desc(jobSearches.createdAt));
}

/** Merges keyword insights of several searches (counts are summed, never estimated). */
export function mergeInsights(items: KeywordInsightData[]): {
  keywords: KeywordStat[];
  titles: TitleStat[];
  countryNotes: string[];
  sampleSize: number;
} {
  const sampleSize = items.reduce((s, i) => s + i.sampleSize, 0);
  const kw = new Map<string, KeywordStat>();
  for (const item of items) {
    for (const k of item.keywords) {
      const key = normalizeText(k.canonical);
      const prev = kw.get(key);
      if (!prev) kw.set(key, { ...k, aliases: [...k.aliases], listingIds: [...k.listingIds] });
      else {
        prev.listingCount += k.listingCount;
        prev.requiredCount += k.requiredCount;
        prev.desiredCount += k.desiredCount;
        prev.aliases = uniqueStrings([...prev.aliases, ...k.aliases]);
        prev.listingIds.push(...k.listingIds);
      }
    }
  }
  const keywords = [...kw.values()]
    .map((k) => ({ ...k, frequency: sampleSize ? k.listingCount / sampleSize : 0 }))
    .sort((a, b) => b.listingCount - a.listingCount || b.requiredCount - a.requiredCount);

  const tt = new Map<string, TitleStat>();
  for (const item of items) {
    for (const t of item.titles) {
      const key = normalizeText(t.canonical);
      const prev = tt.get(key);
      if (!prev) tt.set(key, { ...t, titles: [...t.titles] });
      else {
        prev.listingCount += t.listingCount;
        prev.titles = uniqueStrings([...prev.titles, ...t.titles]);
      }
    }
  }
  const titles = [...tt.values()]
    .map((t) => ({ ...t, frequency: sampleSize ? t.listingCount / sampleSize : 0 }))
    .sort((a, b) => b.listingCount - a.listingCount);

  return {
    keywords,
    titles,
    countryNotes: uniqueStrings(items.flatMap((i) => i.countryNotes)),
    sampleSize,
  };
}

export async function getMarketContext(
  userId: string,
  searchIds: string[],
): Promise<MarketContext | null> {
  if (!searchIds.length) return null;
  const [searches, insights] = await Promise.all([
    db
      .select()
      .from(jobSearches)
      .where(and(eq(jobSearches.userId, userId), inArray(jobSearches.id, searchIds))),
    db
      .select()
      .from(marketInsights)
      .where(
        and(
          eq(marketInsights.userId, userId),
          eq(marketInsights.kind, "keywords"),
          inArray(marketInsights.searchId, searchIds),
        ),
      ),
  ]);
  const data = insights.map((i) => i.data as KeywordInsightData).filter(Boolean);
  if (!data.length) return null;
  const merged = mergeInsights(data);
  return {
    searches: searches.map((s) => ({
      role: s.role,
      country: s.country,
      sampleSize: s.listingsCount,
      date: (s.completedAt ?? s.createdAt).toISOString().slice(0, 10),
    })),
    keywords: merged.keywords,
    titles: merged.titles,
    countryNotes: merged.countryNotes,
  };
}
