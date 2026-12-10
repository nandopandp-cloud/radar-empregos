import { describe, expect, it } from "vitest";
import { exportFileName, renderProfileMarkdown } from "@/lib/export";

describe("renderProfileMarkdown", () => {
  const md = renderProfileMarkdown({
    name: "Meu perfil",
    language: "pt",
    generatedAt: new Date("2026-12-09T12:00:00Z"),
    sections: [
      { kind: "headline", label: "Headline", content: "Head of Product | B2B SaaS", details: null, status: "approved" },
      { kind: "experience", label: "Acme", content: "Liderou o time.", details: { title: "Head of Product" }, status: "draft" },
      {
        kind: "skills",
        label: "Competências",
        content: "",
        status: "draft",
        details: {
          topFive: ["Discovery"],
          groups: [
            {
              category: "technical",
              items: [
                { name: "SQL", status: "in_profile", evidence: "" },
                { name: "Kubernetes", status: "needs_confirmation", evidence: "" },
              ],
            },
          ],
          remove: [],
          rationale: "",
        },
      },
      { kind: "about", label: "Sobre", content: "   ", details: null, status: "pending" },
    ],
  });

  it("includes approved and draft content, flagging drafts", () => {
    expect(md).toContain("## Headline (aprovada)\n\nHead of Product | B2B SaaS");
    expect(md).toContain("## Acme (rascunho — revisar antes de publicar)\n\nHead of Product\n\nLiderou o time.");
  });
  it("never lists unconfirmed skills as part of the profile", () => {
    expect(md).toContain("Técnicas: SQL");
    expect(md).toContain("(Só adicione se for verdade: Kubernetes)");
    expect(md).not.toMatch(/Técnicas:.*Kubernetes/);
  });
  it("skips empty sections", () => {
    expect(md).not.toContain("## Sobre");
  });
  it("builds safe file names", () => {
    expect(exportFileName("Otimização — Lisboa!", "en", "md")).toBe("otimizacao-lisboa-en.md");
  });
});
