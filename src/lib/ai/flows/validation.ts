import "server-only";
import { asc, eq } from "drizzle-orm";
import { renderCandidateContext, renderMarketContext } from "@/lib/ai/context";
import { assertBudget, describeAiError, generateStructured } from "@/lib/ai/client";
import { VALIDATOR } from "@/lib/ai/prompts";
import { validationSchema, type ValidationOutput } from "@/lib/ai/schemas";
import { getMarketContext } from "@/lib/data/market";
import { getProfileBundle } from "@/lib/data/profile";
import { db } from "@/lib/db";
import {
  linkedinProfiles,
  optimizationProjects,
  optimizedSections,
  type ScoreBreakdown,
  type ScoreCriterion,
} from "@/lib/db/schema";
import {
  composeScore,
  keywordCoverage,
  requiredCoverage,
  snapshotToText,
  type CoverageResult,
} from "@/lib/scoring/quality";

export type ValidationData = {
  before: ScoreBreakdown;
  after: ScoreBreakdown;
  keywords: { before: CoverageResult; after: CoverageResult; incorporated: string[] } | null;
  required: { before: CoverageResult; after: CoverageResult } | null;
  ai: ValidationOutput;
  market: { sampleSize: number; searches: { role: string; country: string; date: string }[] } | null;
  approvedSections: number;
  totalSections: number;
};

const AI_CRITERIA: Record<string, { label: string; weight: number }> = {
  clarity: { label: "Clareza do posicionamento", weight: 10 },
  seniority: { label: "Compatibilidade de senioridade", weight: 10 },
  descriptions: { label: "Qualidade das descrições", weight: 15 },
  narrative: { label: "Consistência da narrativa", weight: 10 },
  market_fit: { label: "Adequação aos mercados", weight: 5 },
};

export function assembleOptimizedText(sections: (typeof optimizedSections.$inferSelect)[]): string {
  return sections
    .filter((s) => s.kind !== "other")
    .map((s) => {
      const title =
        s.kind === "experience" && s.details && typeof s.details === "object" && "title" in s.details
          ? `${String((s.details as { title: string }).title)}\n`
          : "";
      return `## ${s.label}\n${title}${s.content}`;
    })
    .join("\n\n");
}

export async function runValidation(projectId: string) {
  const project = await db.query.optimizationProjects.findFirst({
    where: eq(optimizationProjects.id, projectId),
  });
  if (!project) return;
  try {
    await assertBudget(project.userId);
    await db
      .update(optimizationProjects)
      .set({ validationStatus: "running" })
      .where(eq(optimizationProjects.id, projectId));

    const [bundle, snapshotRow, market, allSections] = await Promise.all([
      getProfileBundle(project.userId),
      db.query.linkedinProfiles.findFirst({ where: eq(linkedinProfiles.id, project.linkedinProfileId) }),
      getMarketContext(project.userId, project.searchIds),
      db
        .select()
        .from(optimizedSections)
        .where(eq(optimizedSections.projectId, projectId))
        .orderBy(asc(optimizedSections.position)),
    ]);
    const sections = allSections.filter((s) => s.language === project.language && s.content.trim());
    if (!snapshotRow?.data) throw new Error("Perfil original não encontrado ou ainda não processado.");
    if (!sections.length) throw new Error("Gere as seções otimizadas antes de validar.");

    const originalText = snapshotToText(snapshotRow.data);
    const optimizedText = assembleOptimizedText(sections);

    const ai = await generateStructured({
      userId: project.userId,
      flow: "quality_analyst.validation",
      system: VALIDATOR,
      context: [renderCandidateContext(bundle), renderMarketContext(market)].join("\n\n"),
      prompt: `<perfil_original>\n${originalText}\n</perfil_original>\n\n<perfil_otimizado>\n${optimizedText}\n</perfil_otimizado>\n\nAvalie os dois perfis nos critérios clarity, seniority, descriptions, narrative e market_fit e audite afirmações não sustentadas no perfil otimizado.`,
      schema: validationSchema,
      effort: "high",
    });

    const kwBefore = market ? keywordCoverage(originalText, market.keywords) : null;
    const kwAfter = market ? keywordCoverage(optimizedText, market.keywords) : null;
    const rqBefore = market ? requiredCoverage(originalText, market.keywords) : null;
    const rqAfter = market ? requiredCoverage(optimizedText, market.keywords) : null;
    const total = market?.searches.reduce((s, x) => s + x.sampleSize, 0) ?? 0;

    const build = (side: "before" | "after"): ScoreBreakdown => {
      const criteria: ScoreCriterion[] = [];
      const kw = side === "before" ? kwBefore : kwAfter;
      const rq = side === "before" ? rqBefore : rqAfter;
      if (kw) {
        criteria.push({
          key: "keywords",
          label: "Cobertura de palavras-chave",
          weight: 30,
          value: kw.value,
          method: "deterministic",
          explanation: `${kw.matched.length}/${kw.considered} palavras-chave mais frequentes em ${total} vagas, ponderadas pela frequência.`,
        });
      }
      if (rq && rq.considered > 0) {
        criteria.push({
          key: "required",
          label: "Aderência às competências obrigatórias",
          weight: 20,
          value: rq.value,
          method: "deterministic",
          explanation: `${rq.matched.length}/${rq.considered} competências majoritariamente obrigatórias nas vagas.`,
        });
      }
      for (const c of ai.criteria) {
        const cfg = AI_CRITERIA[c.key];
        if (!cfg) continue;
        criteria.push({
          key: c.key,
          label: cfg.label,
          weight: cfg.weight,
          value: Math.max(0, Math.min(10, side === "before" ? c.before : c.after)) * 10,
          method: "ai_rubric",
          explanation: c.explanation,
        });
      }
      return composeScore(criteria);
    };

    const data: ValidationData = {
      before: build("before"),
      after: build("after"),
      keywords:
        kwBefore && kwAfter
          ? {
              before: kwBefore,
              after: kwAfter,
              incorporated: kwAfter.matched.filter((k) => !kwBefore.matched.includes(k)),
            }
          : null,
      required: rqBefore && rqAfter ? { before: rqBefore, after: rqAfter } : null,
      ai,
      market: market
        ? { sampleSize: total, searches: market.searches.map(({ role, country, date }) => ({ role, country, date })) }
        : null,
      approvedSections: sections.filter((s) => s.status === "approved").length,
      totalSections: sections.length,
    };
    await db
      .update(optimizationProjects)
      .set({ validation: data, validationStatus: "completed", validatedAt: new Date() })
      .where(eq(optimizationProjects.id, projectId));
  } catch (error) {
    await db
      .update(optimizationProjects)
      .set({ validationStatus: "failed", validation: { error: describeAiError(error) } })
      .where(eq(optimizationProjects.id, projectId));
  }
}
