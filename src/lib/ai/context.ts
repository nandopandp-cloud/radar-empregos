import "server-only";
import type { LinkedinSnapshot } from "@/lib/db/schema";
import type { ProfileBundle } from "@/lib/data/profile";
import {
  PROFICIENCY_LABELS,
  SENIORITY_LABELS,
  WORK_MODEL_LABELS,
} from "@/lib/labels";
import type { KeywordStat, TitleStat } from "@/lib/scoring/market";

/**
 * Shared structured context used by every flow, so all agents work on the
 * same professional history. Rendered deterministically (stable ordering) to
 * maximize prompt-cache hits.
 */
export function renderCandidateContext(b: ProfileBundle): string {
  const lines: string[] = ["<historico_profissional>"];
  const p = b.profile;
  lines.push(
    `Nome: ${p?.fullName ?? "(não informado)"}`,
    `Localização: ${[p?.city, p?.country].filter(Boolean).join(", ") || "(não informada)"}`,
    `Cargo atual declarado: ${p?.currentTitle ?? "(não informado)"}`,
  );
  if (p?.summary) lines.push(`Resumo declarado: ${p.summary}`);

  const o = b.objectives;
  lines.push("", "## Objetivos profissionais");
  if (o) {
    lines.push(
      `Cargos desejados: ${o.targetRoles.join("; ") || "-"}`,
      `Áreas: ${o.areas.join("; ") || "-"}`,
      `Senioridade desejada: ${o.seniority ? SENIORITY_LABELS[o.seniority] : "-"}`,
      `Países prioritários: ${o.countries.join("; ") || "-"}`,
      `Modelo de trabalho: ${o.workModels.map((w) => WORK_MODEL_LABELS[w]).join(", ") || "-"}`,
      `Aberto a relocation: ${o.openToRelocation ? "sim" : "não"}`,
      `Faixa salarial: ${o.salaryMin ?? "?"}–${o.salaryMax ?? "?"} ${o.salaryCurrency ?? ""} / ${o.salaryPeriod === "month" ? "mês" : "ano"}`,
    );
  } else lines.push("(não informados)");

  lines.push("", "## Experiências");
  if (!b.experiences.length) lines.push("(nenhuma cadastrada)");
  for (const e of b.experiences) {
    lines.push(
      "",
      `### [exp:${e.id}] ${e.title} — ${e.company}`,
      `Período: ${e.startDate ?? "?"} a ${e.isCurrent ? "atual" : (e.endDate ?? "?")}${e.location ? ` · ${e.location}` : ""}`,
    );
    if (e.companyContext) lines.push(`Contexto da empresa: ${e.companyContext}`);
    if (e.responsibilities) lines.push(`Responsabilidades: ${e.responsibilities}`);
    if (e.deliveries) lines.push(`Principais entregas: ${e.deliveries}`);
    if (e.results) lines.push(`Resultados: ${e.results}`);
    if (e.peopleLed) lines.push(`Pessoas lideradas: ${e.peopleLed}`);
    if (e.technologies.length) lines.push(`Tecnologias/ferramentas: ${e.technologies.join(", ")}`);
    if (e.competencies.length) lines.push(`Competências: ${e.competencies.join(", ")}`);
    const facts = b.facts.filter((f) => f.experienceId === e.id);
    for (const f of facts) lines.push(`Fato confirmado (${f.kind}): ${f.statement}`);
  }

  const looseFacts = b.facts.filter((f) => !f.experienceId);
  if (looseFacts.length) {
    lines.push("", "## Outros fatos confirmados pelo profissional");
    for (const f of looseFacts) lines.push(`- (${f.kind}) ${f.statement}`);
  }

  lines.push("", "## Formação e certificações");
  if (!b.education.length) lines.push("(nenhuma cadastrada)");
  for (const ed of b.education) {
    lines.push(
      `- [${ed.kind}] ${ed.title}${ed.field ? ` (${ed.field})` : ""} — ${ed.institution}${ed.endYear ? `, ${ed.endYear}` : ""}`,
    );
  }

  lines.push("", "## Competências cadastradas");
  lines.push(b.skills.map((s) => `${s.name} [${s.category}]`).join("; ") || "(nenhuma)");

  lines.push("", "## Idiomas");
  lines.push(
    b.languages.map((l) => `${l.language}: ${PROFICIENCY_LABELS[l.proficiency]}`).join("; ") ||
      "(não informados)",
  );
  lines.push("</historico_profissional>");
  return lines.join("\n");
}

export function renderLinkedinSnapshot(s: LinkedinSnapshot, label = "perfil_linkedin_atual"): string {
  const na = (key: string, empty: string) => (s.unavailable?.includes(key) ? "(não incluído na fonte; não avaliar como vazio)" : empty);
  return [
    `<${label}>`,
    `Headline: ${s.headline || "(vazia)"}`,
    `Localização: ${s.location || "(vazia)"}`,
    `Sobre:\n${s.about || "(vazio)"}`,
    "Experiências:",
    ...(s.experiences.length
      ? s.experiences.map(
          (e, i) =>
            `${i + 1}. ${e.title} — ${e.company} (${e.period})\n${e.description || "(sem descrição)"}`,
        )
      : ["(nenhuma)"]),
    `Competências (${s.skills.length}): ${s.skills.join(", ") || "(nenhuma)"}`,
    `Em destaque: ${s.featured.join("; ") || na("featured", "(vazio)")}`,
    ...(s.projects?.length ? [`Projetos e publicações: ${s.projects.join("; ")}`] : []),
    `Formação: ${s.education.join("; ") || "(vazio)"}`,
    `Certificações: ${s.certifications.join("; ") || "(vazio)"}`,
    `Idiomas: ${s.languages.join("; ") || "(vazio)"}`,
    `Recomendações recebidas: ${s.recommendationsCount ?? "desconhecido"}`,
    ...(s.unavailable?.includes("photo") ? ["Foto e banner: não incluídos na fonte (orientação apenas qualitativa)."] : []),
    `</${label}>`,
  ].join("\n");
}

export type MarketContext = {
  searches: {
    role: string;
    country: string;
    sampleSize: number;
    date: string;
  }[];
  keywords: KeywordStat[];
  titles: TitleStat[];
  countryNotes: string[];
};

export function renderMarketContext(m: MarketContext | null): string {
  if (!m || !m.searches.length) {
    return "<dados_de_mercado>Nenhuma pesquisa de mercado vinculada. Não cite frequências de mercado.</dados_de_mercado>";
  }
  const total = m.searches.reduce((s, x) => s + x.sampleSize, 0);
  return [
    "<dados_de_mercado>",
    `Amostra: ${total} vagas reais (${m.searches
      .map((s) => `${s.role} · ${s.country} · ${s.sampleSize} vagas em ${s.date}`)
      .join(" | ")})`,
    "Palavras-chave (vagas que mencionam / obrigatório / desejável):",
    ...m.keywords
      .slice(0, 40)
      .map(
        (k) =>
          `- ${k.canonical} [${k.category}]: ${k.listingCount}/${total} · obrig. ${k.requiredCount} · desej. ${k.desiredCount}${k.aliases.length ? ` · variações: ${k.aliases.slice(0, 4).join(", ")}` : ""}`,
      ),
    "Títulos equivalentes usados pelo mercado:",
    ...m.titles.slice(0, 10).map((t) => `- ${t.canonical}: ${t.titles.join(" / ")} (${t.listingCount} vagas)`),
    ...(m.countryNotes.length ? ["Observações por país:", ...m.countryNotes.map((n) => `- ${n}`)] : []),
    "</dados_de_mercado>",
  ].join("\n");
}
