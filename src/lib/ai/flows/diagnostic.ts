import "server-only";
import { eq } from "drizzle-orm";
import {
  renderCandidateContext,
  renderLinkedinSnapshot,
  renderMarketContext,
} from "@/lib/ai/context";
import { assertBudget, describeAiError, generateStructured } from "@/lib/ai/client";
import { extractLinkedinSnapshot } from "@/lib/ai/flows/profile";
import { QUALITY_ANALYST } from "@/lib/ai/prompts";
import { diagnosticSchema, type DiagnosticOutput } from "@/lib/ai/schemas";
import { getMarketContext } from "@/lib/data/market";
import { getProfileBundle } from "@/lib/data/profile";
import { renderProvenance } from "@/lib/linkedin/input-check";
import { db } from "@/lib/db";
import {
  linkedinProfiles,
  profileDiagnostics,
  type ScoreCriterion,
} from "@/lib/db/schema";
import {
  completeness,
  composeScore,
  keywordCoverage,
  snapshotToText,
  type CompletenessItem,
  type CoverageResult,
} from "@/lib/scoring/quality";

export type DiagnosticResult = DiagnosticOutput & {
  completenessItems: CompletenessItem[];
  keywordCoverage: CoverageResult | null;
  market: { sampleSize: number; searches: { role: string; country: string; date: string }[] } | null;
};

const SECTION_WEIGHTS = {
  headline: { label: "Headline", weight: 15 },
  about: { label: "Sobre", weight: 15 },
  experience: { label: "Experiências", weight: 20 },
  skills: { label: "Competências", weight: 10 },
} as const;

export async function runDiagnostic(diagnosticId: string) {
  const diag = await db.query.profileDiagnostics.findFirst({
    where: eq(profileDiagnostics.id, diagnosticId),
  });
  if (!diag || diag.status === "completed") return;
  const userId = diag.userId;

  try {
    await assertBudget(userId);
    await db
      .update(profileDiagnostics)
      .set({ status: "running", startedAt: new Date(), progress: "Analisando o perfil…", error: null })
      .where(eq(profileDiagnostics.id, diagnosticId));

    const snapshotRow = await db.query.linkedinProfiles.findFirst({
      where: eq(linkedinProfiles.id, diag.linkedinProfileId),
    });
    if (!snapshotRow || snapshotRow.userId !== userId) throw new Error("Perfil do LinkedIn não encontrado.");
    let snapshot = snapshotRow.data;
    if (!snapshot) {
      await db
        .update(profileDiagnostics)
        .set({ progress: "Lendo e estruturando o conteúdo do perfil…" })
        .where(eq(profileDiagnostics.id, diagnosticId));
      snapshot = await extractLinkedinSnapshot(userId, snapshotRow.rawText, snapshotRow.source);
      await db.update(linkedinProfiles).set({ data: snapshot }).where(eq(linkedinProfiles.id, snapshotRow.id));
      await db
        .update(profileDiagnostics)
        .set({ progress: "Avaliando cada seção com a rubrica de qualidade…" })
        .where(eq(profileDiagnostics.id, diagnosticId));
    }

    const [bundle, market] = await Promise.all([
      getProfileBundle(userId),
      diag.jobSearchId ? getMarketContext(userId, [diag.jobSearchId]) : Promise.resolve(null),
    ]);

    const ai = await generateStructured({
      userId,
      flow: "quality_analyst.diagnostic",
      system: QUALITY_ANALYST,
      context: [renderCandidateContext(bundle), renderMarketContext(market)].join("\n\n"),
      prompt: `${renderProvenance(snapshotRow.source, snapshotRow.rawText)}\n\n${renderLinkedinSnapshot(snapshot)}\n\nFaça o diagnóstico completo do perfil do LinkedIn acima em relação aos objetivos profissionais e ao histórico. Avalie cada seção (headline, about, experience, skills, featured, complementary) com a rubrica de 0 a 10. Liste pontos fortes, fracos, informações ausentes, problemas de posicionamento, inconsistências entre LinkedIn e histórico, oportunidades e recomendações priorizadas.`,
      schema: diagnosticSchema,
      effort: "high",
    });

    await db
      .update(profileDiagnostics)
      .set({ progress: "Calculando o indicador de qualidade…" })
      .where(eq(profileDiagnostics.id, diagnosticId));

    const comp = completeness(snapshot);
    const coverage = market ? keywordCoverage(snapshotToText(snapshot), market.keywords) : null;

    const criteria: ScoreCriterion[] = [];
    for (const [key, cfg] of Object.entries(SECTION_WEIGHTS)) {
      const section = ai.sections.find((s) => s.key === key);
      criteria.push({
        key,
        label: cfg.label,
        weight: cfg.weight,
        value: Math.max(0, Math.min(10, section?.score ?? 0)) * 10,
        method: "ai_rubric",
        explanation: section?.assessment ?? "Seção não avaliada.",
      });
    }
    criteria.push({
      key: "completeness",
      label: "Completude do perfil",
      weight: 15,
      value: comp.value,
      method: "deterministic",
      explanation: `${comp.items.filter((i) => i.ok).length} de ${comp.items.length} itens de completude atendidos.`,
    });
    criteria.push({
      key: "objective_fit",
      label: "Aderência aos objetivos",
      weight: 10,
      value: Math.max(0, Math.min(10, ai.objectiveFit.score)) * 10,
      method: "ai_rubric",
      explanation: ai.objectiveFit.explanation,
    });
    if (coverage && market) {
      const total = market.searches.reduce((s, x) => s + x.sampleSize, 0);
      criteria.push({
        key: "market_keywords",
        label: "Palavras-chave do mercado",
        weight: 15,
        value: coverage.value,
        method: "deterministic",
        explanation: `${coverage.matched.length} das ${coverage.considered} palavras-chave mais frequentes em ${total} vagas analisadas aparecem no perfil (ponderado pela frequência).`,
      });
    }
    const breakdown = composeScore(criteria);

    const result: DiagnosticResult = {
      ...ai,
      completenessItems: comp.items,
      keywordCoverage: coverage,
      market: market
        ? {
            sampleSize: market.searches.reduce((s, x) => s + x.sampleSize, 0),
            searches: market.searches.map(({ role, country, date }) => ({ role, country, date })),
          }
        : null,
    };

    await db
      .update(profileDiagnostics)
      .set({
        status: "completed",
        completedAt: new Date(),
        score: breakdown.total,
        scoreBreakdown: breakdown,
        result,
        progress: null,
      })
      .where(eq(profileDiagnostics.id, diagnosticId));
  } catch (error) {
    await db
      .update(profileDiagnostics)
      .set({ status: "failed", error: describeAiError(error), completedAt: new Date(), progress: null })
      .where(eq(profileDiagnostics.id, diagnosticId));
  }
}
