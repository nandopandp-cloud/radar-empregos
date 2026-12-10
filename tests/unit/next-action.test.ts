import { describe, expect, it } from "vitest";
import { nextRecommendedAction, type JourneyState } from "@/lib/next-action";

const base: JourneyState = {
  onboardingDone: true,
  profilePercent: 100,
  hasDiagnostic: true,
  diagnosticRunning: false,
  hasMarketSearch: true,
  latestDiagnosticUsesMarket: true,
  latestDiagnosticId: "d1",
  project: null,
};

describe("nextRecommendedAction", () => {
  it("follows the journey: onboarding → market → diagnostic → optimization → review → validation", () => {
    expect(nextRecommendedAction({ ...base, onboardingDone: false }).href).toBe("/app/onboarding");
    expect(nextRecommendedAction({ ...base, hasMarketSearch: false }).href).toBe("/app/mercado");
    expect(nextRecommendedAction({ ...base, hasDiagnostic: false }).href).toBe("/app/diagnostico");
    expect(nextRecommendedAction(base).href).toBe("/app/otimizacao?diagnostico=d1");
    const project = { id: "p1", total: 5, approved: 2, validated: false, validationOutdated: false };
    expect(nextRecommendedAction({ ...base, project }).href).toBe("/app/otimizacao/p1");
    expect(nextRecommendedAction({ ...base, project: { ...project, approved: 5 } }).href).toBe("/app/otimizacao/p1/validacao");
  });
  it("asks to revalidate after edits", () => {
    const a = nextRecommendedAction({ ...base, project: { id: "p1", total: 1, approved: 1, validated: true, validationOutdated: true } });
    expect(a.title).toMatch(/Revalide/);
  });
});
