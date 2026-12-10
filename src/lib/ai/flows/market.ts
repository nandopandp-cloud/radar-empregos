import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { and, eq, inArray } from "drizzle-orm";
import {
  assertBudget,
  describeAiError,
  fallbackParams,
  generateStructured,
  getAnthropic,
  MODEL,
  recordUsage,
} from "@/lib/ai/client";
import {
  LISTING_EXTRACTOR,
  MARKET_RESEARCHER,
  SEO_STRATEGIST,
} from "@/lib/ai/prompts";
import {
  keywordClustersSchema,
  listingsExtractionSchema,
  marketComparisonSchema,
  type ExtractedListing,
} from "@/lib/ai/schemas";
import { db } from "@/lib/db";
import {
  jobListings,
  jobSearches,
  marketInsights,
  type SearchProgress,
} from "@/lib/db/schema";
import { SENIORITY_LABELS, WORK_MODEL_LABELS } from "@/lib/labels";
import {
  aggregateKeywords,
  aggregateTitles,
  type KeywordStat,
  type TitleStat,
} from "@/lib/scoring/market";
import {
  canonicalUrl,
  extractUrls,
  sourceDomain,
  uniqueStrings,
} from "@/lib/text/normalize";

export type KeywordInsightData = {
  keywords: KeywordStat[];
  titles: TitleStat[];
  countryNotes: string[];
  sampleSize: number;
  generatedAt: string;
};

type Search = typeof jobSearches.$inferSelect;

async function setProgress(searchId: string, progress: SearchProgress) {
  await db.update(jobSearches).set({ progress }).where(eq(jobSearches.id, searchId));
}

function researchPrompt(s: Search): string {
  const today = new Date().toISOString().slice(0, 10);
  const criteria = [
    `Cargo: ${s.role}`,
    `País: ${s.country}${s.remoteInternational ? " (incluir vagas remotas internacionais abertas a profissionais residentes nesse país)" : ""}`,
    s.city ? `Cidade: ${s.city}` : null,
    s.seniority ? `Senioridade: ${SENIORITY_LABELS[s.seniority]}` : null,
    s.workModel ? `Modelo de trabalho: ${WORK_MODEL_LABELS[s.workModel]}` : null,
    s.jobLanguage ? `Idioma da vaga: ${s.jobLanguage}` : null,
    s.sector ? `Setor: ${s.sector}` : null,
  ].filter(Boolean);
  return `Hoje é ${today}. Encontre até ${s.targetCount} vagas reais e atuais (priorize as publicadas nos últimos 60 dias) com os critérios:\n${criteria.join("\n")}\n\nConsidere nomenclaturas equivalentes do cargo usadas nesse mercado e no idioma local. Leia as páginas das vagas para extrair os requisitos completos. Entregue somente vagas verificadas.`;
}

/** Every URL returned by the server tools (search results, fetched pages,
 *  dynamic-filtering output) — the allow-list for listing URLs. */
function collectToolUrls(blocks: Anthropic.Beta.BetaContentBlock[], into: Set<string>) {
  for (const block of blocks) {
    if (block.type === "text") {
      for (const c of block.citations ?? []) {
        if ("url" in c && typeof c.url === "string") into.add(canonicalUrl(c.url));
      }
      continue;
    }
    if (block.type === "server_tool_use" || block.type === "thinking") continue;
    for (const url of extractUrls(JSON.stringify(block))) into.add(canonicalUrl(url));
  }
}

function finalText(blocks: Anthropic.Beta.BetaContentBlock[]): string {
  return blocks
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

async function research(search: Search): Promise<{ report: string; toolUrls: Set<string> }> {
  const anthropic = getAnthropic();
  const toolUrls = new Set<string>();
  const progress: SearchProgress = {
    stage: "searching",
    searches: 0,
    pagesRead: 0,
    message: "Pesquisando vagas em fontes públicas…",
  };
  let lastWrite = 0;
  const flush = async (force = false) => {
    if (!force && Date.now() - lastWrite < 1500) return;
    lastWrite = Date.now();
    await setProgress(search.id, progress);
  };
  await flush(true);

  const tools: Anthropic.Beta.BetaToolUnion[] = [
    { type: "web_search_20260318", name: "web_search", max_uses: 12 },
    {
      type: "web_fetch_20260318",
      name: "web_fetch",
      max_uses: Math.min(search.targetCount + 5, 20),
      max_content_tokens: 12000,
    },
  ];
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    { role: "user", content: researchPrompt(search) },
  ];
  let container: string | undefined;
  const allBlocks: Anthropic.Beta.BetaContentBlock[] = [];
  let report = "";

  for (let attempt = 0; attempt < 6; attempt++) {
    const stream = anthropic.beta.messages.stream({
      model: MODEL,
      max_tokens: 64000,
      system: [{ type: "text", text: MARKET_RESEARCHER, cache_control: { type: "ephemeral" } }],
      messages,
      tools,
      output_config: { effort: "medium" },
      ...(container ? { container } : {}),
      ...fallbackParams(),
    });
    stream.on("contentBlock", (block) => {
      if (block.type === "server_tool_use") {
        if (block.name === "web_search") {
          progress.searches++;
          progress.stage = "searching";
          progress.message = "Pesquisando vagas em fontes públicas…";
        } else if (block.name === "web_fetch") {
          progress.pagesRead++;
          progress.stage = "reading";
          progress.message = "Lendo as descrições completas das vagas…";
        }
        void flush();
      }
    });
    const message = await stream.finalMessage();
    await recordUsage(search.userId, "market_researcher.search", message.model, message.usage);
    if (message.container?.id) container = message.container.id;
    allBlocks.push(...message.content);
    collectToolUrls(message.content, toolUrls);

    if (message.stop_reason === "refusal") {
      throw new Error("A pesquisa foi recusada pelo modelo. Ajuste os critérios e tente novamente.");
    }
    if (message.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: message.content });
      continue;
    }
    report = finalText(message.content);
    break;
  }
  if (!report) report = finalText(allBlocks);
  await flush(true);
  return { report, toolUrls };
}

function cleanList(values: string[], max = 25) {
  return uniqueStrings(values.map((v) => v.trim()).filter((v) => v.length > 1 && v.length < 300)).slice(0, max);
}

/** Runs a market search end-to-end. Never throws: failures are persisted. */
export async function runJobSearch(searchId: string) {
  const search = await db.query.jobSearches.findFirst({ where: eq(jobSearches.id, searchId) });
  if (!search || search.status === "completed") return;

  try {
    await assertBudget(search.userId);
    await db
      .update(jobSearches)
      .set({ status: "running", startedAt: new Date(), error: null })
      .where(eq(jobSearches.id, searchId));

    const { report, toolUrls } = await research(search);
    if (!report.trim()) throw new Error("A pesquisa não retornou resultados.");

    await setProgress(searchId, {
      stage: "extracting",
      searches: 0,
      pagesRead: 0,
      message: "Extraindo requisitos e competências de cada vaga…",
    });
    const extracted = await generateStructured({
      userId: search.userId,
      flow: "market_researcher.extract",
      system: LISTING_EXTRACTOR,
      context: `<relatorio_de_pesquisa>\n${report}\n</relatorio_de_pesquisa>`,
      prompt: "Converta todas as vagas do relatório em dados estruturados.",
      schema: listingsExtractionSchema,
      effort: "low",
    });

    // Keep only listings whose URL was actually returned by the web tools.
    const seen = new Set<string>();
    const verified: ExtractedListing[] = [];
    let discarded = 0;
    for (const l of extracted.listings) {
      const key = canonicalUrl(l.url);
      const valid = /^https?:\/\//.test(l.url) && toolUrls.has(key) && l.company.trim() && l.title.trim();
      if (!valid || seen.has(key)) {
        discarded++;
        continue;
      }
      seen.add(key);
      verified.push(l);
    }
    const kept = verified.slice(0, search.targetCount);

    const inserted = kept.length
      ? await db
          .insert(jobListings)
          .values(
            kept.map((l) => ({
              searchId,
              userId: search.userId,
              company: l.company.trim(),
              title: l.title.trim(),
              country: l.country,
              location: l.location,
              workModel: l.workModel === "unknown" ? null : l.workModel,
              summary: l.summary,
              requiredRequirements: cleanList(l.requiredRequirements),
              desiredRequirements: cleanList(l.desiredRequirements),
              hardSkills: cleanList(l.hardSkills),
              softSkills: cleanList(l.softSkills),
              tools: cleanList(l.tools),
              methodologies: cleanList(l.methodologies),
              responsibilities: cleanList(l.responsibilities, 15),
              seniority: l.seniority,
              languagesRequired: cleanList(l.languagesRequired, 6),
              salary: l.salary,
              url: l.url.trim(),
              sourceDomain: sourceDomain(l.url),
              publishedAt: l.publishedAt,
            })),
          )
          .returning()
      : [];

    if (inserted.length) {
      await setProgress(searchId, {
        stage: "aggregating",
        searches: 0,
        pagesRead: 0,
        message: "Consolidando palavras-chave e nomenclaturas…",
      });
      await buildKeywordInsight(search.userId, searchId, search.country, inserted);
    }

    await db
      .update(jobSearches)
      .set({
        status: "completed",
        completedAt: new Date(),
        listingsCount: inserted.length,
        discardedCount: discarded + (verified.length - kept.length),
        progress: {
          stage: "done",
          searches: 0,
          pagesRead: 0,
          message: inserted.length
            ? `${inserted.length} vagas verificadas.`
            : "Nenhuma vaga verificável foi encontrada com esses critérios.",
        },
      })
      .where(eq(jobSearches.id, searchId));
  } catch (error) {
    await db
      .update(jobSearches)
      .set({ status: "failed", error: describeAiError(error), completedAt: new Date() })
      .where(eq(jobSearches.id, searchId));
  }
}

type ListingRow = typeof jobListings.$inferSelect;

async function buildKeywordInsight(
  userId: string,
  searchId: string,
  country: string,
  listings: ListingRow[],
) {
  const compact = listings.map((l, i) => ({
    n: i + 1,
    title: l.title,
    required: l.requiredRequirements,
    desired: l.desiredRequirements,
    hard: l.hardSkills,
    soft: l.softSkills,
    tools: l.tools,
    methods: l.methodologies,
    responsibilities: l.responsibilities,
    languages: l.languagesRequired,
  }));
  const clusters = await generateStructured({
    userId,
    flow: "seo_strategist.clusters",
    system: SEO_STRATEGIST,
    context: `<vagas pais="${country}">\n${JSON.stringify(compact)}\n</vagas>`,
    prompt:
      "Agrupe os termos destas vagas em clusters de palavras-chave (competências, ferramentas, metodologias, responsabilidades e idiomas) e agrupe os títulos de cargo equivalentes. Inclua no máximo 80 clusters, priorizando os mais recorrentes. Liste observações específicas do país apenas se estiverem nas vagas.",
    schema: keywordClustersSchema,
    effort: "medium",
  });

  const keywords = aggregateKeywords(listings, clusters.clusters);
  const titles = aggregateTitles(listings, clusters.titleGroups);
  const data: KeywordInsightData = {
    keywords,
    titles,
    countryNotes: clusters.countryNotes,
    sampleSize: listings.length,
    generatedAt: new Date().toISOString(),
  };
  await db.delete(marketInsights).where(
    and(eq(marketInsights.searchId, searchId), eq(marketInsights.kind, "keywords")),
  );
  await db.insert(marketInsights).values({
    userId,
    kind: "keywords",
    searchId,
    searchIds: [searchId],
    sampleSize: listings.length,
    status: "completed",
    data,
  });
}

/* -------------------------------------------------------------------------- */
/*                         Cross-market comparison                            */
/* -------------------------------------------------------------------------- */

export type ComparisonData = {
  markets: {
    searchId: string;
    label: string;
    country: string;
    sampleSize: number;
    date: string;
    topKeywords: { canonical: string; listingCount: number; requiredCount: number }[];
    titles: { canonical: string; titles: string[]; listingCount: number }[];
  }[];
  analysis: import("@/lib/ai/schemas").MarketComparisonOutput;
};

export async function runComparison(insightId: string) {
  const insight = await db.query.marketInsights.findFirst({ where: eq(marketInsights.id, insightId) });
  if (!insight || insight.kind !== "comparison") return;
  try {
    await db.update(marketInsights).set({ status: "running" }).where(eq(marketInsights.id, insightId));
    const searches = await db
      .select()
      .from(jobSearches)
      .where(and(eq(jobSearches.userId, insight.userId), inArray(jobSearches.id, insight.searchIds)));
    const kwInsights = await db
      .select()
      .from(marketInsights)
      .where(
        and(
          eq(marketInsights.userId, insight.userId),
          eq(marketInsights.kind, "keywords"),
          inArray(marketInsights.searchId, insight.searchIds),
        ),
      );

    const markets: ComparisonData["markets"] = searches.flatMap((s) => {
      const k = kwInsights.find((i) => i.searchId === s.id)?.data as KeywordInsightData | undefined;
      if (!k) return [];
      return [
        {
          searchId: s.id,
          label: `${s.role} · ${s.country}`,
          country: s.country,
          sampleSize: k.sampleSize,
          date: (s.completedAt ?? s.createdAt).toISOString(),
          topKeywords: k.keywords.slice(0, 30).map((x) => ({
            canonical: x.canonical,
            listingCount: x.listingCount,
            requiredCount: x.requiredCount,
          })),
          titles: k.titles.map((t) => ({ canonical: t.canonical, titles: t.titles, listingCount: t.listingCount })),
        },
      ];
    });
    if (markets.length < 2) throw new Error("Selecione ao menos duas pesquisas concluídas com vagas.");

    const analysis = await generateStructured({
      userId: insight.userId,
      flow: "seo_strategist.compare",
      system: SEO_STRATEGIST,
      context: `<mercados>\n${JSON.stringify(markets)}\n</mercados>`,
      prompt:
        "Compare os mercados acima: equivalência de títulos de cargo por responsabilidade, competências comuns, competências específicas de cada mercado, diferenças de requisitos e recomendações de posicionamento para quem quer ser encontrado nesses mercados. Use somente termos presentes nos dados. Use como 'market' o país.",
      schema: marketComparisonSchema,
      effort: "medium",
    });
    const data: ComparisonData = { markets, analysis };
    await db
      .update(marketInsights)
      .set({
        status: "completed",
        data,
        sampleSize: markets.reduce((s, m) => s + m.sampleSize, 0),
      })
      .where(eq(marketInsights.id, insightId));
  } catch (error) {
    await db
      .update(marketInsights)
      .set({ status: "failed", error: describeAiError(error) })
      .where(eq(marketInsights.id, insightId));
  }
}
