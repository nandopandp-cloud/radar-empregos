import { describe, expect, it } from "vitest";
import { aggregateKeywords, aggregateTitles, isMostlyRequired, type ListingForAggregation } from "@/lib/scoring/market";

const listing = (id: string, p: Partial<ListingForAggregation>): ListingForAggregation => ({
  id,
  title: "Product Manager",
  country: "Portugal",
  requiredRequirements: [],
  desiredRequirements: [],
  hardSkills: [],
  softSkills: [],
  tools: [],
  methodologies: [],
  responsibilities: [],
  languagesRequired: [],
  ...p,
});

const listings = [
  listing("a", { requiredRequirements: ["Experiência com SQL"], tools: ["Jira"] }),
  listing("b", { desiredRequirements: ["Conhecimento de SQL"], methodologies: ["Scrum"] }),
  listing("c", { requiredRequirements: ["Scrum Master certificado"], hardSkills: ["Discovery de produto"], title: "Gestor de Produto" }),
  listing("d", { hardSkills: ["Python"] }),
];

describe("aggregateKeywords", () => {
  it("counts real listings, splitting required vs desirable, ignoring unmatched clusters", () => {
    const stats = aggregateKeywords(listings, [
      { canonical: "SQL", aliases: [], category: "hard_skill" },
      { canonical: "Scrum", aliases: ["Scrum Master"], category: "methodology" },
      { canonical: "Kubernetes", aliases: [], category: "tool" },
    ]);
    expect(stats.map((s) => s.canonical)).toEqual(["Scrum", "SQL"]); // tie broken by requiredCount (1 vs 1) then name
    const sql = stats.find((s) => s.canonical === "SQL")!;
    expect(sql).toMatchObject({ listingCount: 2, requiredCount: 1, desiredCount: 1, frequency: 0.5, listingIds: ["a", "b"] });
    expect(stats.find((s) => s.canonical === "Kubernetes")).toBeUndefined();
  });

  it("returns frequency 0 on an empty sample instead of dividing by zero", () => {
    expect(aggregateKeywords([], [{ canonical: "SQL", aliases: [], category: "hard_skill" }])).toEqual([]);
  });

  it("classifies mostly-required terms", () => {
    const [stat] = aggregateKeywords([listings[0], listings[2]], [{ canonical: "Scrum", aliases: [], category: "methodology" }]);
    expect(isMostlyRequired(stat)).toBe(true);
  });
});

describe("aggregateTitles", () => {
  it("groups equivalent titles and counts listings", () => {
    const [group] = aggregateTitles(listings, [
      { canonical: "Product Manager", titles: ["Product Manager", "Gestor de Produto"], rationale: "mesmas responsabilidades" },
    ]);
    expect(group.listingCount).toBe(4);
    expect(group.frequency).toBe(1);
  });
});
