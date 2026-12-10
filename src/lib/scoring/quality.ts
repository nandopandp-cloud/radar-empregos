import type {
  LinkedinSnapshot,
  ScoreBreakdown,
  ScoreCriterion,
} from "@/lib/db/schema";
import { containsAny, normalizeText } from "@/lib/text/normalize";
import type { KeywordStat } from "./market";

export const SCORE_DISCLAIMER =
  "Indicador interno do LinkedIn Optimizer, calculado a partir dos critérios abaixo. Não é o algoritmo, o ranking ou o Social Selling Index do LinkedIn, nem uma probabilidade de contratação.";

const clamp = (n: number, min = 0, max = 100) =>
  Math.max(min, Math.min(max, Math.round(n)));

/** Weighted average of criteria; weights are normalized to sum 100. */
export function composeScore(criteria: ScoreCriterion[]): ScoreBreakdown {
  const totalWeight = criteria.reduce((s, c) => s + c.weight, 0) || 1;
  const normalized = criteria.map((c) => ({
    ...c,
    weight: Math.round((c.weight / totalWeight) * 1000) / 10,
    value: clamp(c.value),
  }));
  const total = clamp(
    normalized.reduce((s, c) => s + (c.value * c.weight) / 100, 0),
  );
  return { total, criteria: normalized, disclaimer: SCORE_DISCLAIMER };
}

const FEATURED_LABEL = "Seção Em destaque utilizada";

export type CompletenessItem = { label: string; ok: boolean; points: number };

/** Deterministic completeness of the LinkedIn snapshot. */
export function completeness(s: LinkedinSnapshot): {
  value: number;
  items: CompletenessItem[];
} {
  const describedExperiences = s.experiences.filter(
    (e) => e.description.trim().length >= 120,
  ).length;
  const items: CompletenessItem[] = [
    { label: "Headline preenchida", ok: s.headline.trim().length >= 20, points: 15 },
    { label: "Seção Sobre com pelo menos 600 caracteres", ok: s.about.trim().length >= 600, points: 15 },
    { label: "Ao menos 2 experiências cadastradas", ok: s.experiences.length >= 2, points: 10 },
    {
      label: "Experiências com descrição (mín. 120 caracteres)",
      ok: s.experiences.length > 0 && describedExperiences / s.experiences.length >= 0.6,
      points: 15,
    },
    { label: "Pelo menos 10 competências", ok: s.skills.length >= 10, points: 10 },
    { label: "Formação acadêmica", ok: s.education.length > 0, points: 8 },
    { label: "Idiomas informados", ok: s.languages.length > 0, points: 7 },
    { label: FEATURED_LABEL, ok: s.featured.length > 0, points: 8 },
    { label: "Certificações", ok: s.certifications.length > 0, points: 4 },
    { label: "Recomendações recebidas", ok: (s.recommendationsCount ?? 0) > 0, points: 5 },
    { label: "Localização informada", ok: s.location.trim().length > 0, points: 3 },
  ];
  // Items the source cannot show (e.g. "featured" in the official export) are left out, not failed.
  const considered = s.unavailable?.includes("featured") ? items.filter((i) => i.label !== FEATURED_LABEL) : items;
  const max = considered.reduce((t, i) => t + i.points, 0);
  const got = considered.filter((i) => i.ok).reduce((t, i) => t + i.points, 0);
  return { value: clamp((got / max) * 100), items: considered };
}

export type CoverageResult = {
  value: number;
  matched: string[];
  missing: string[];
  considered: number;
};

/**
 * Share of market keywords (weighted by how many listings mention them)
 * present in the profile text.
 */
export function keywordCoverage(
  profileText: string,
  keywords: Pick<KeywordStat, "canonical" | "aliases" | "listingCount">[],
  limit = 30,
): CoverageResult {
  const top = keywords.slice(0, limit);
  const text = normalizeText(profileText);
  let total = 0;
  let got = 0;
  const matched: string[] = [];
  const missing: string[] = [];
  for (const k of top) {
    total += k.listingCount;
    if (containsAny(text, [k.canonical, ...k.aliases])) {
      got += k.listingCount;
      matched.push(k.canonical);
    } else missing.push(k.canonical);
  }
  return {
    value: total ? clamp((got / total) * 100) : 0,
    matched,
    missing,
    considered: top.length,
  };
}

/** Coverage restricted to terms that are mostly mandatory in the listings. */
export function requiredCoverage(
  profileText: string,
  keywords: KeywordStat[],
): CoverageResult {
  const required = keywords.filter(
    (k) => k.listingCount > 0 && k.requiredCount / k.listingCount >= 0.5,
  );
  return keywordCoverage(profileText, required, 25);
}

export function snapshotToText(s: LinkedinSnapshot): string {
  return [
    s.headline,
    s.about,
    ...s.experiences.map((e) => `${e.title} ${e.company} ${e.description}`),
    s.skills.join(", "),
    s.certifications.join(", "),
    s.languages.join(", "),
    ...(s.projects ?? []),
  ].join("\n");
}
