import type { SkillsOutput } from "@/lib/ai/schemas";
import { CONTENT_LANGUAGE_LABELS, SKILL_CATEGORY_LABELS, type ContentLanguage } from "@/lib/labels";

export type ExportSection = {
  kind: "headline" | "about" | "experience" | "skills" | "other";
  label: string;
  content: string;
  details: unknown;
  status: string;
};

type OtherDetails = { recommendations: { area: string; recommendation: string; rationale: string }[] };

const STATUS_NOTE: Record<string, string> = { approved: "aprovada", draft: "rascunho — revisar antes de publicar" };

function experienceTitle(details: unknown) {
  return details && typeof details === "object" && "title" in details ? String((details as { title: unknown }).title) : null;
}

function sectionBody(s: ExportSection): string {
  if (s.kind === "skills" && s.details) {
    const d = s.details as SkillsOutput;
    const lines: string[] = [];
    if (d.topFive?.length) lines.push(`Fixar no topo: ${d.topFive.join(", ")}`);
    for (const g of d.groups ?? []) {
      const items = g.items.filter((i) => i.status !== "needs_confirmation").map((i) => i.name);
      if (items.length) lines.push(`${SKILL_CATEGORY_LABELS[g.category]}: ${items.join(", ")}`);
    }
    const toConfirm = (d.groups ?? []).flatMap((g) => g.items.filter((i) => i.status === "needs_confirmation").map((i) => i.name));
    if (toConfirm.length) lines.push(`(Só adicione se for verdade: ${toConfirm.join(", ")})`);
    return lines.join("\n");
  }
  if (s.kind === "other" && s.details) {
    return (s.details as OtherDetails).recommendations.map((r) => `- ${r.recommendation}`).join("\n");
  }
  const title = s.kind === "experience" ? experienceTitle(s.details) : null;
  return title ? `${title}\n\n${s.content}` : s.content;
}

/** Plain Markdown version of the optimized profile, ready to paste section by section. */
export function renderProfileMarkdown(input: {
  name: string;
  language: ContentLanguage;
  sections: ExportSection[];
  generatedAt?: Date;
}): string {
  const out: string[] = [
    `# ${input.name}`,
    "",
    `Idioma: ${CONTENT_LANGUAGE_LABELS[input.language]} · Exportado em ${(input.generatedAt ?? new Date()).toLocaleDateString("pt-BR")}`,
    "",
    "Conteúdo gerado a partir do seu histórico e revisado por você. Confira cada afirmação antes de publicar no LinkedIn.",
  ];
  for (const s of input.sections) {
    const body = sectionBody(s).trim();
    if (!body) continue;
    const note = STATUS_NOTE[s.status];
    out.push("", `## ${s.label}${note ? ` (${note})` : ""}`, "", body);
  }
  return `${out.join("\n")}\n`;
}

export function exportFileName(name: string, language: string, ext: string) {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `${slug || "perfil-otimizado"}-${language}.${ext}`;
}
