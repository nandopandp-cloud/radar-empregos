import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  renderCandidateContext,
  renderLinkedinSnapshot,
  renderMarketContext,
} from "@/lib/ai/context";
import { assertBudget, describeAiError, generateStructured } from "@/lib/ai/client";
import type { DiagnosticResult } from "@/lib/ai/flows/diagnostic";
import { PROFILE_WRITER } from "@/lib/ai/prompts";
import {
  aboutSchema,
  experienceSchema,
  headlineSchema,
  otherSectionsSchema,
  skillsSchema,
  translationSchema,
  type SkillsOutput,
} from "@/lib/ai/schemas";
import { getMarketContext } from "@/lib/data/market";
import { getProfileBundle } from "@/lib/data/profile";
import { db } from "@/lib/db";
import {
  linkedinProfiles,
  optimizationProjects,
  optimizationVersions,
  optimizedSections,
  profileDiagnostics,
} from "@/lib/db/schema";
import { CONTENT_LANGUAGE_LABELS, SKILL_CATEGORY_LABELS, WRITING_TONES, type ContentLanguage, type WritingTone } from "@/lib/labels";
import { normalizeText } from "@/lib/text/normalize";

export const LIMITS = { headline: 220, about: 2600, experience: 2000 } as const;

const LANGUAGE_INSTRUCTIONS: Record<ContentLanguage, string> = {
  pt: "Escreva em português do Brasil, com a linguagem profissional usada por recrutadores brasileiros.",
  en: "Write in professional international English, using the job titles and keywords recruiters use in the target markets.",
  es: "Escribe en español profesional de España (salvo que los mercados objetivo sean latinoamericanos), con la terminología que usan los reclutadores.",
};

type Project = typeof optimizationProjects.$inferSelect;
type Section = typeof optimizedSections.$inferSelect;

/** Shared, stable context for every section of a project (prompt-cached). */
async function projectContext(project: Project) {
  const [bundle, snapshotRow, market, diagnostic] = await Promise.all([
    getProfileBundle(project.userId),
    db.query.linkedinProfiles.findFirst({ where: eq(linkedinProfiles.id, project.linkedinProfileId) }),
    getMarketContext(project.userId, project.searchIds),
    project.diagnosticId
      ? db.query.profileDiagnostics.findFirst({ where: eq(profileDiagnostics.id, project.diagnosticId) })
      : Promise.resolve(undefined),
  ]);
  if (!snapshotRow?.data || snapshotRow.userId !== project.userId) throw new Error("Perfil do LinkedIn não encontrado ou ainda não processado.");
  const diag = diagnostic?.result as DiagnosticResult | undefined;
  const diagText = diag
    ? [
        "<diagnostico>",
        diag.summary,
        "Recomendações:",
        ...diag.recommendations.map((r) => `- [${r.priority}] ${r.section}: ${r.title} — ${r.action}`),
        "</diagnostico>",
      ].join("\n")
    : "";
  const tone = WRITING_TONES[(bundle.profile?.writingTone as WritingTone) ?? "professional"] ?? WRITING_TONES.professional;
  const context = [
    renderCandidateContext(bundle),
    `<preferencia_de_tom>\n${tone.instruction}\n</preferencia_de_tom>`,
    renderLinkedinSnapshot(snapshotRow.data),
    renderMarketContext(market),
    diagText,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { context, bundle, snapshot: snapshotRow.data, market };
}

/** Creates the section rows of a project (idempotent). */
export async function ensureSections(projectId: string) {
  const project = await db.query.optimizationProjects.findFirst({
    where: eq(optimizationProjects.id, projectId),
  });
  if (!project) throw new Error("Projeto não encontrado.");
  const existing = await db
    .select({ id: optimizedSections.id })
    .from(optimizedSections)
    .where(eq(optimizedSections.projectId, projectId));
  if (existing.length) return;

  const [bundle, snapshotRow] = await Promise.all([
    getProfileBundle(project.userId),
    db.query.linkedinProfiles.findFirst({ where: eq(linkedinProfiles.id, project.linkedinProfileId) }),
  ]);
  const snap = snapshotRow?.data;
  if (!snap) throw new Error("Perfil do LinkedIn ainda não processado.");
  const lang = project.language;
  let position = 0;
  type Draft = Pick<typeof optimizedSections.$inferInsert, "kind" | "label" | "originalText" | "experienceId">;
  const drafts: Draft[] = [
    { kind: "headline", label: "Headline", originalText: snap.headline },
    { kind: "about", label: "Sobre", originalText: snap.about },
    ...bundle.experiences.map((e) => {
      const match = snap.experiences.find(
        (s) =>
          normalizeText(s.company).includes(normalizeText(e.company)) ||
          normalizeText(e.company).includes(normalizeText(s.company)),
      );
      return {
        kind: "experience" as const,
        experienceId: e.id,
        label: `${e.title} — ${e.company}`,
        originalText: match ? `${match.title}\n${match.description}`.trim() : "",
      };
    }),
    { kind: "skills", label: "Competências", originalText: snap.skills.join(", ") },
    {
      kind: "other",
      label: "Outras seções",
      originalText: [
        snap.featured.length ? `Em destaque: ${snap.featured.join("; ")}` : "",
        snap.education.length ? `Formação: ${snap.education.join("; ")}` : "",
        snap.certifications.length ? `Certificações: ${snap.certifications.join("; ")}` : "",
        snap.languages.length ? `Idiomas: ${snap.languages.join("; ")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
  const rows = drafts.map((r) => ({ ...r, projectId, userId: project.userId, language: lang, position: position++ }));
  await db.insert(optimizedSections).values(rows);
}

function skillsToText(o: SkillsOutput): string {
  const lines: string[] = [];
  if (o.topFive.length) lines.push(`Destaques: ${o.topFive.join(", ")}`, "");
  for (const g of o.groups) {
    const items = g.items.filter((i) => i.status !== "needs_confirmation").map((i) => i.name);
    if (items.length) lines.push(`${SKILL_CATEGORY_LABELS[g.category]}: ${items.join(", ")}`);
  }
  return lines.join("\n");
}

type Generated = {
  content: string;
  details: unknown;
  rationale: string;
  keywords: string[];
  missingInfo: string[];
};

async function writeSection(
  section: Section,
  ctx: Awaited<ReturnType<typeof projectContext>>,
  instructions?: string,
): Promise<Generated> {
  const lang = LANGUAGE_INSTRUCTIONS[section.language];
  const extra = instructions?.trim()
    ? `\n\nInstruções adicionais do usuário para esta versão (respeite as regras de integridade): ${instructions.trim()}`
    : "";
  const common = { userId: section.userId, system: PROFILE_WRITER, context: ctx.context, effort: "high" as const };

  switch (section.kind) {
    case "headline": {
      const o = await generateStructured({
        ...common,
        flow: "profile_writer.headline",
        schema: headlineSchema,
        prompt: `Crie 4 alternativas de headline para o LinkedIn (máx. ${LIMITS.headline} caracteres cada), com ângulos de posicionamento diferentes, para os cargos e mercados-alvo. Cada uma deve comunicar cargo/senioridade, especialidades e palavras-chave relevantes sem excesso. Justifique cada alternativa. ${lang}${extra}`,
      });
      const alternatives = o.alternatives.slice(0, 5);
      return {
        content: alternatives[0]?.text ?? "",
        details: { alternatives, selected: 0 },
        rationale: alternatives[0]?.rationale ?? "",
        keywords: alternatives[0]?.keywords ?? [],
        missingInfo: o.missingInfo,
      };
    }
    case "about": {
      const o = await generateStructured({
        ...common,
        flow: "profile_writer.about",
        schema: aboutSchema,
        prompt: `Escreva a seção Sobre (máx. ${LIMITS.about} caracteres): apresente a trajetória, especialidades, senioridade, resultados concretos que existem no histórico e diferenciais, com narrativa natural e palavras-chave relevantes ao mercado-alvo. Parágrafos curtos; pode terminar com uma lista curta de especialidades. ${lang}${extra}`,
      });
      return { content: o.text, details: null, rationale: o.rationale, keywords: o.keywords, missingInfo: o.missingInfo };
    }
    case "experience": {
      const o = await generateStructured({
        ...common,
        flow: "profile_writer.experience",
        schema: experienceSchema,
        prompt: `Reescreva a descrição da experiência [exp:${section.experienceId}] (${section.label}) para o LinkedIn (máx. ${LIMITS.experience} caracteres). Estrutura: 1-2 linhas de contexto da empresa e escopo da função; depois 3 a 6 bullets orientados a resultado (verbo de ação + o que + escopo + resultado quando existir); por fim, uma linha de competências demonstradas. Use apenas dados desta experiência no histórico. O campo title deve ser o cargo real registrado. ${lang}${extra}`,
      });
      return {
        content: o.text,
        details: { title: o.title },
        rationale: o.rationale,
        keywords: o.keywords,
        missingInfo: o.missingInfo,
      };
    }
    case "skills": {
      const o = await generateStructured({
        ...common,
        flow: "profile_writer.skills",
        schema: skillsSchema,
        prompt: `Recomende a lista de competências do LinkedIn com base nas vagas analisadas e no histórico. Classifique em technical, leadership, strategic, behavioral e tools. Status: in_profile (já está no LinkedIn), evidenced (não está no LinkedIn mas há evidência no histórico), needs_confirmation (pedida pelo mercado, sem evidência — o usuário precisa confirmar se é verdadeira). Use a nomenclatura do mercado. Indique as 5 para fixar no topo e as que devem sair (redundantes ou irrelevantes). Nomes das competências no idioma: ${CONTENT_LANGUAGE_LABELS[section.language]}.${extra}`,
      });
      return { content: skillsToText(o), details: o, rationale: o.rationale, keywords: o.topFive, missingInfo: [] };
    }
    case "other": {
      const o = await generateStructured({
        ...common,
        flow: "profile_writer.other",
        schema: otherSectionsSchema,
        prompt: `Dê recomendações objetivas para as seções Formação, Certificações, Idiomas, Projetos, Publicações, Em destaque e Recomendações profissionais, considerando o mercado-alvo. Não sugira afirmar certificações ou formações que a pessoa não tem; você pode sugerir obtê-las se forem muito pedidas pelo mercado, deixando claro que é uma sugestão. Escreva em português do Brasil.${extra}`,
      });
      return {
        content: o.recommendations.map((r) => `• ${r.recommendation}`).join("\n"),
        details: o,
        rationale: o.rationale,
        keywords: [],
        missingInfo: [],
      };
    }
  }
}

export async function generateSection(sectionId: string, opts: { instructions?: string; regenerate?: boolean } = {}) {
  const section = await db.query.optimizedSections.findFirst({ where: eq(optimizedSections.id, sectionId) });
  if (!section) return;
  const project = await db.query.optimizationProjects.findFirst({
    where: eq(optimizationProjects.id, section.projectId),
  });
  if (!project) return;
  await db
    .update(optimizedSections)
    .set({ status: "generating", error: null })
    .where(eq(optimizedSections.id, sectionId));
  try {
    await assertBudget(section.userId);
    const ctx = await projectContext(project);
    const out = await writeSection(section, ctx, opts.instructions);
    await db
      .update(optimizedSections)
      .set({
        status: "draft",
        content: out.content,
        details: out.details,
        rationale: out.rationale,
        keywords: out.keywords,
        missingInfo: out.missingInfo,
        approvedAt: null,
      })
      .where(eq(optimizedSections.id, sectionId));
    await db.insert(optimizationVersions).values({
      sectionId,
      projectId: section.projectId,
      userId: section.userId,
      content: out.content,
      rationale: out.rationale,
      event: opts.regenerate ? "ai_regenerated" : "ai_generated",
    });
  } catch (error) {
    await db
      .update(optimizedSections)
      .set({ status: "failed", error: describeAiError(error) })
      .where(eq(optimizedSections.id, sectionId));
  }
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(size, queue.length) }, async () => {
      while (queue.length) await fn(queue.shift()!);
    }),
  );
}

/** Generates every pending section of a project. */
export async function runOptimization(projectId: string) {
  try {
    await db
      .update(optimizationProjects)
      .set({ status: "running", error: null })
      .where(eq(optimizationProjects.id, projectId));
    await ensureSections(projectId);
    const sections = await db
      .select()
      .from(optimizedSections)
      .where(eq(optimizedSections.projectId, projectId))
      .orderBy(asc(optimizedSections.position));
    const pending = sections.filter((s) => s.status === "pending" || s.status === "failed");
    // Headline first warms the prompt cache for the shared context.
    if (pending[0]) await generateSection(pending[0].id);
    await pool(pending.slice(1), 3, (s) => generateSection(s.id));
    await db
      .update(optimizationProjects)
      .set({ status: "completed" })
      .where(eq(optimizationProjects.id, projectId));
  } catch (error) {
    await db
      .update(optimizationProjects)
      .set({ status: "failed", error: describeAiError(error) })
      .where(eq(optimizationProjects.id, projectId));
  }
}

/** Creates (or marks for refresh) the localized copy of a section. Fast: run it in the request. */
export async function prepareTranslation(sectionId: string, target: ContentLanguage): Promise<string> {
  const section = await db.query.optimizedSections.findFirst({ where: eq(optimizedSections.id, sectionId) });
  if (!section) throw new Error("Seção não encontrada.");
  if (!["headline", "about", "experience"].includes(section.kind)) {
    throw new Error("Esta seção não possui tradução.");
  }
  if (!section.content.trim()) throw new Error("Gere o conteúdo da seção antes de localizá-la.");
  const existing = await db.query.optimizedSections.findFirst({
    where: and(
      eq(optimizedSections.projectId, section.projectId),
      eq(optimizedSections.kind, section.kind),
      eq(optimizedSections.language, target),
      section.experienceId ? eq(optimizedSections.experienceId, section.experienceId) : undefined,
    ),
  });
  if (existing) {
    await db
      .update(optimizedSections)
      .set({ status: "generating", error: null })
      .where(eq(optimizedSections.id, existing.id));
    return existing.id;
  }
  const [row] = await db
    .insert(optimizedSections)
    .values({
      projectId: section.projectId,
      userId: section.userId,
      kind: section.kind,
      experienceId: section.experienceId,
      language: target,
      label: section.label,
      position: section.position,
      originalText: section.originalText,
      status: "generating",
    })
    .returning({ id: optimizedSections.id });
  return row.id;
}

/** Fills the localized copy prepared by prepareTranslation (long-running AI call). */
export async function translateSection(sectionId: string, target: ContentLanguage, targetId?: string): Promise<string> {
  const rowId = targetId ?? (await prepareTranslation(sectionId, target));
  const section = await db.query.optimizedSections.findFirst({ where: eq(optimizedSections.id, sectionId) });
  if (!section) throw new Error("Seção não encontrada.");
  const row = { id: rowId };

  try {
    await assertBudget(section.userId);
    const limit = LIMITS[section.kind as keyof typeof LIMITS];
    const o = await generateStructured({
      userId: section.userId,
      flow: "profile_writer.translate",
      system: PROFILE_WRITER,
      prompt: `Localize o texto abaixo para ${CONTENT_LANGUAGE_LABELS[target]} profissional, adaptando nomenclaturas de cargo e palavras-chave às convenções do mercado (não é tradução literal). Não acrescente nem remova fatos. Limite: ${limit} caracteres.\n\n<texto>\n${section.content}\n</texto>\n\n${LANGUAGE_INSTRUCTIONS[target]}`,
      schema: translationSchema,
      effort: "medium",
    });
    await db
      .update(optimizedSections)
      .set({
        status: "draft",
        content: o.text,
        rationale: `Versão localizada a partir de ${CONTENT_LANGUAGE_LABELS[section.language]}. ${o.notes}`,
        keywords: section.keywords,
        details: section.kind === "headline" ? null : section.details,
        error: null,
        approvedAt: null,
      })
      .where(eq(optimizedSections.id, row.id));
    await db.insert(optimizationVersions).values({
      sectionId: row.id,
      projectId: section.projectId,
      userId: section.userId,
      content: o.text,
      rationale: o.notes,
      event: "ai_generated",
    });
  } catch (error) {
    await db
      .update(optimizedSections)
      .set({ status: "failed", error: describeAiError(error) })
      .where(eq(optimizedSections.id, row.id));
  }
  return row.id;
}

export const sectionInstructionsSchema = z.string().max(600).optional();
