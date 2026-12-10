import { describe, expect, it } from "vitest";
import { canonicalUrl, containsAny, normalizeText, sourceDomain, uniqueStrings } from "@/lib/text/normalize";

describe("normalizeText", () => {
  it("removes accents and case but keeps skill symbols", () => {
    expect(normalizeText("Gestão de PRODUTO")).toBe("gestao de produto");
    expect(normalizeText("C++, C#, Node.js e CI/CD.")).toBe("c++ c# node.js e ci/cd");
  });
});

describe("containsAny", () => {
  it("matches whole words or phrases only", () => {
    const text = normalizeText("Experiência com Java e liderança de squads");
    expect(containsAny(text, ["java"])).toBe(true);
    expect(containsAny(text, ["javascript"])).toBe(false);
    expect(containsAny(text, ["Liderança de squads"])).toBe(true);
    expect(containsAny(normalizeText("JavaScript"), ["java"])).toBe(false);
  });
});

describe("canonicalUrl", () => {
  it("drops tracking params, hash, www and trailing slash", () => {
    expect(canonicalUrl("https://www.example.com/jobs/123/?utm_source=x&id=9#apply")).toBe("example.com/jobs/123?id=9");
    expect(canonicalUrl("https://example.com/jobs/123")).toBe(canonicalUrl("https://www.example.com/jobs/123/?trk=feed"));
  });
  it("extracts the source domain", () => {
    expect(sourceDomain("https://www.net-empregos.com/vaga/1")).toBe("net-empregos.com");
    expect(sourceDomain("not a url")).toBe("");
  });
});

describe("uniqueStrings", () => {
  it("dedupes ignoring accents and case", () => {
    expect(uniqueStrings(["Gestão", "gestao", " SQL ", "sql", ""])).toEqual(["Gestão", "SQL"]);
  });
});
