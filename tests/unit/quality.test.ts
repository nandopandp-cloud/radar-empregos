import { describe, expect, it } from "vitest";
import type { ScoreCriterion } from "@/lib/db/schema";
import { composeScore, keywordCoverage, requiredCoverage, SCORE_DISCLAIMER } from "@/lib/scoring/quality";
import type { KeywordStat } from "@/lib/scoring/market";

const criterion = (key: string, weight: number, value: number): ScoreCriterion => ({
  key,
  label: key,
  weight,
  value,
  method: "deterministic",
  explanation: "",
});

describe("composeScore", () => {
  it("normalizes weights to 100 and computes the weighted total", () => {
    const s = composeScore([criterion("a", 30, 100), criterion("b", 10, 0)]);
    expect(s.criteria.map((c) => c.weight)).toEqual([75, 25]);
    expect(s.total).toBe(75);
    expect(s.disclaimer).toBe(SCORE_DISCLAIMER);
  });
  it("clamps values to 0..100", () => {
    expect(composeScore([criterion("a", 1, 140)]).total).toBe(100);
    expect(composeScore([criterion("a", 1, -5)]).total).toBe(0);
  });
});

const kw = (canonical: string, listingCount: number, requiredCount = 0, aliases: string[] = []): KeywordStat => ({
  canonical,
  aliases,
  category: "hard_skill",
  listingCount,
  requiredCount,
  desiredCount: listingCount - requiredCount,
  frequency: listingCount / 10,
  listingIds: [],
});

describe("keywordCoverage", () => {
  it("weights matches by how many listings mention the term", () => {
    const r = keywordCoverage("Experiência com SQL e roadmap", [kw("SQL", 8), kw("Python", 2), kw("Roadmap", 0)]);
    expect(r.matched).toEqual(["SQL", "Roadmap"]);
    expect(r.missing).toEqual(["Python"]);
    expect(r.value).toBe(80);
  });
  it("accepts aliases", () => {
    expect(keywordCoverage("gestão de stakeholders", [kw("Stakeholder management", 3, 0, ["gestão de stakeholders"])]).value).toBe(100);
  });
  it("restricts required coverage to mostly-mandatory terms", () => {
    const r = requiredCoverage("Python", [kw("SQL", 4, 3), kw("Python", 4, 1)]);
    expect(r.considered).toBe(1);
    expect(r.value).toBe(0);
  });
});
