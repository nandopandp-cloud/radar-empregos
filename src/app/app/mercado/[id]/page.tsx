import { ArrowLeftIcon, ExternalLinkIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, asc, eq } from "drizzle-orm";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { PageContainer } from "@/components/app/page-header";
import { HeaderSkeleton, PageSkeleton } from "@/components/app/page-skeleton";
import { RunProgress } from "@/components/app/run-progress";
import { StatusBadge } from "@/components/app/status-badge";
import { KeywordExplorer } from "@/components/market/keyword-explorer";
import { SearchActions } from "@/components/market/search-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { KeywordInsightData } from "@/lib/ai/flows/market";
import { db } from "@/lib/db";
import { jobListings, jobSearches, marketInsights } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";
import { SENIORITY_LABELS, WORK_MODEL_LABELS } from "@/lib/labels";
import { effectiveStatus, STALE_MESSAGE } from "@/lib/runs";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Resultado da pesquisa" };
export const maxDuration = 300;

const STAGES = ["searching", "reading", "extracting", "aggregating"] as const;

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const search = await db.query.jobSearches.findFirst({ where: and(eq(jobSearches.id, id), eq(jobSearches.userId, user.id)) });
  if (!search) notFound();
  const status = effectiveStatus(search.status, search.startedAt, search.createdAt);
  const criteria = [
    search.city,
    search.seniority ? SENIORITY_LABELS[search.seniority] : null,
    search.workModel ? WORK_MODEL_LABELS[search.workModel] : null,
    search.jobLanguage,
    search.sector,
    search.remoteInternational ? "inclui remoto internacional" : null,
  ].filter(Boolean);

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1.5">
        <Link href="/app/mercado" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-3" /> Pesquisa de mercado
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          {search.role} · {search.country}
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <StatusBadge status={status} />
          <span>{formatDateTime(search.completedAt ?? search.createdAt)}</span>
          {criteria.length > 0 && <span>· {criteria.join(" · ")}</span>}
        </div>
      </div>
      <SearchActions id={search.id} status={status} />
    </div>
  );

  if (status === "queued" || status === "running") {
    const p = search.progress;
    const step = p ? STAGES.indexOf(p.stage as (typeof STAGES)[number]) : 0;
    const counters = p && (p.searches || p.pagesRead) ? ` ${p.searches} buscas · ${p.pagesRead} páginas lidas.` : "";
    return (
      <>
        <AutoRefresh active intervalMs={3000} />
        {header}
        <RunProgress
          title="Pesquisando vagas reais"
          message={`${p?.message ?? "Na fila…"}${counters} Uma pesquisa leva de 2 a 5 minutos.`}
          steps={["Busca nas fontes", "Leitura das vagas", "Extração de requisitos", "Palavras-chave"]}
          currentStep={Math.max(0, step)}
        />
      </>
    );
  }
  if (status === "failed") {
    return (
      <>
        {header}
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle>A pesquisa não foi concluída</CardTitle>
            <CardDescription>{search.error ?? STALE_MESSAGE}</CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }

  const [listings, insight] = await Promise.all([
    db.select().from(jobListings).where(and(eq(jobListings.searchId, id), eq(jobListings.userId, user.id))).orderBy(asc(jobListings.company)),
    db.query.marketInsights.findFirst({
      where: and(eq(marketInsights.searchId, id), eq(marketInsights.userId, user.id), eq(marketInsights.kind, "keywords")),
    }),
  ]);
  const data = insight?.data as KeywordInsightData | undefined;

  if (!listings.length) {
    return (
      <>
        {header}
        <Card>
          <CardHeader>
            <CardTitle>Nenhuma vaga verificável encontrada</CardTitle>
            <CardDescription>
              Não encontramos anúncios com link verificado para esses critérios{search.discardedCount ? ` (${search.discardedCount} resultados descartados por não terem fonte confirmada)` : ""}.
              Tente um título mais comum no mercado local, outro idioma ou menos filtros.
            </CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }

  return (
    <>
      {header}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="gap-1 py-5">
          <CardContent>
            <p className="text-xs text-muted-foreground">Vagas analisadas</p>
            <p className="text-2xl font-semibold tabular">{listings.length}</p>
            {search.discardedCount > 0 && <p className="text-xs text-muted-foreground">{search.discardedCount} descartadas sem fonte verificada</p>}
          </CardContent>
        </Card>
        <Card className="gap-1 py-5">
          <CardContent>
            <p className="text-xs text-muted-foreground">Fontes distintas</p>
            <p className="text-2xl font-semibold tabular">{new Set(listings.map((l) => l.sourceDomain)).size}</p>
          </CardContent>
        </Card>
        <Card className="gap-1 py-5">
          <CardContent>
            <p className="text-xs text-muted-foreground">Data da pesquisa</p>
            <p className="text-base font-semibold">{formatDateTime(search.completedAt)}</p>
          </CardContent>
        </Card>
      </div>

      {data && (
        <Card>
          <CardHeader>
            <CardTitle>Palavras-chave e competências</CardTitle>
            <CardDescription>Ordenadas pela quantidade de vagas que as mencionam. Base: {data.sampleSize} vagas.</CardDescription>
          </CardHeader>
          <CardContent>
            <KeywordExplorer keywords={data.keywords} sampleSize={data.sampleSize} />
          </CardContent>
        </Card>
      )}

      {data && data.titles.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader>
              <CardTitle>Títulos equivalentes</CardTitle>
              <CardDescription>Agrupados por responsabilidades, não só por semelhança de texto.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-4">
                {data.titles.map((t) => (
                  <li key={t.canonical} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{t.canonical}</p>
                      <span className="text-xs tabular text-muted-foreground">{t.listingCount} vagas</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">{t.titles.map((x) => <Badge key={x} variant="secondary" className="font-normal">{x}</Badge>)}</div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{t.rationale}</p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Particularidades de {search.country}</CardTitle>
              <CardDescription>Observadas nas vagas desta pesquisa.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.countryNotes.length ? (
                <ul className="list-disc space-y-2 pl-4 text-sm leading-relaxed">{data.countryNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhuma particularidade identificada nesta amostra.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Vagas analisadas</CardTitle>
          <CardDescription>Acesse a fonte original de cada oportunidade.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {listings.map((l) => (
              <li key={l.id} className="py-4">
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{l.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {l.company}
                        {l.location ? ` · ${l.location}` : ""}
                        {l.workModel ? ` · ${WORK_MODEL_LABELS[l.workModel as keyof typeof WORK_MODEL_LABELS] ?? l.workModel}` : ""}
                        {l.publishedAt ? ` · publicada ${l.publishedAt}` : ""}
                      </p>
                      {l.salary && <p className="text-xs text-success">{l.salary}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <a href={l.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs text-brand hover:underline">
                        {l.sourceDomain} <ExternalLinkIcon className="size-3" />
                      </a>
                      <span className="text-xs text-muted-foreground group-open:hidden">detalhes</span>
                    </div>
                  </summary>
                  <div className="mt-3 grid gap-4 text-sm md:grid-cols-2">
                    {l.summary && <p className="text-muted-foreground md:col-span-2">{l.summary}</p>}
                    {[
                      ["Requisitos obrigatórios", l.requiredRequirements],
                      ["Requisitos desejáveis", l.desiredRequirements],
                      ["Responsabilidades", l.responsibilities],
                      ["Competências técnicas", l.hardSkills],
                      ["Competências comportamentais", l.softSkills],
                      ["Ferramentas e metodologias", [...l.tools, ...l.methodologies]],
                      ["Idiomas", l.languagesRequired],
                    ]
                      .filter(([, v]) => (v as string[]).length)
                      .map(([label, v]) => (
                        <div key={label as string}>
                          <p className="mb-1 text-xs font-medium text-muted-foreground">{label as string}</p>
                          <ul className="list-disc space-y-0.5 pl-4">{(v as string[]).map((x, i) => <li key={i}>{x}</li>)}</ul>
                        </div>
                      ))}
                    {l.seniority && <p className="text-xs text-muted-foreground">Senioridade: {l.seniority}</p>}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}

export default function SearchResultPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <PageContainer>
      <Suspense fallback={<div className="space-y-8"><HeaderSkeleton /><PageSkeleton rows={2} /></div>}>
        <Content params={params} />
      </Suspense>
    </PageContainer>
  );
}
