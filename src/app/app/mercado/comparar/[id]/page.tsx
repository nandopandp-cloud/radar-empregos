import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, eq } from "drizzle-orm";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { PageContainer } from "@/components/app/page-header";
import { HeaderSkeleton, PageSkeleton } from "@/components/app/page-skeleton";
import { RunProgress } from "@/components/app/run-progress";
import { StatusBadge } from "@/components/app/status-badge";
import { SearchActions } from "@/components/market/search-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ComparisonData } from "@/lib/ai/flows/market";
import { db } from "@/lib/db";
import { marketInsights } from "@/lib/db/schema";
import { formatDate, formatDateTime } from "@/lib/format";
import { effectiveStatus, STALE_MESSAGE } from "@/lib/runs";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Comparação entre mercados" };
export const maxDuration = 300;

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const row = await db.query.marketInsights.findFirst({
    where: and(eq(marketInsights.id, id), eq(marketInsights.userId, user.id), eq(marketInsights.kind, "comparison")),
  });
  if (!row) notFound();
  const status = effectiveStatus(row.status, null, row.createdAt);
  const header = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1.5">
        <Link href="/app/mercado" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-3" /> Pesquisa de mercado
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Comparação entre mercados</h1>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <StatusBadge status={status} /> {formatDateTime(row.createdAt)}
        </div>
      </div>
      <SearchActions id={row.id} status={status} kind="comparison" />
    </div>
  );
  if (status === "queued" || status === "running") {
    return (
      <>
        <AutoRefresh active />
        {header}
        <RunProgress title="Comparando mercados" message="Identificando equivalências de cargos e diferenças de requisitos…" />
      </>
    );
  }
  if (status === "failed" || !row.data) {
    return (
      <>
        {header}
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle>A comparação não foi concluída</CardTitle>
            <CardDescription>{row.error ?? STALE_MESSAGE}</CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }
  const d = row.data as ComparisonData;
  const a = d.analysis;
  return (
    <>
      {header}
      <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(220px, 1fr))` }}>
        {d.markets.map((m) => (
          <Card key={m.searchId} className="gap-2 py-5">
            <CardContent className="space-y-3">
              <div>
                <p className="font-medium">{m.country}</p>
                <p className="text-xs text-muted-foreground">
                  {m.label} · {m.sampleSize} vagas · {formatDate(m.date)}
                </p>
              </div>
              <ol className="space-y-1.5">
                {m.topKeywords.slice(0, 8).map((k) => (
                  <li key={k.canonical} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate">{k.canonical}</span>
                    <span className="text-xs tabular text-muted-foreground">
                      {k.listingCount}/{m.sampleSize}
                    </span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Nomenclaturas equivalentes</CardTitle>
          <CardDescription>Mesma posição, nomes diferentes em cada mercado — equivalência por responsabilidades.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">Posição</th>
                  {d.markets.map((m) => (
                    <th key={m.searchId} className="py-2 pr-4 font-medium">{m.country}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {a.titleEquivalences.map((t) => (
                  <tr key={t.concept} className="align-top">
                    <td className="py-3 pr-4">
                      <p className="font-medium">{t.concept}</p>
                      <p className="mt-1 max-w-xs text-xs text-muted-foreground">{t.rationale}</p>
                    </td>
                    {d.markets.map((m) => {
                      const titles = t.byMarket.find((b) => b.market.toLowerCase() === m.country.toLowerCase())?.titles ?? [];
                      return (
                        <td key={m.searchId} className="py-3 pr-4">
                          <div className="flex flex-wrap gap-1">
                            {titles.length ? titles.map((x) => <Badge key={x} variant="secondary" className="font-normal">{x}</Badge>) : <span className="text-muted-foreground">—</span>}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Competências comuns</CardTitle>
            <CardDescription>Pedidas em todos os mercados comparados.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            {a.sharedCompetencies.map((c) => <Badge key={c} variant="outline" className="font-normal">{c}</Badge>)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Diferenças de requisitos</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-4 text-sm leading-relaxed">{a.requirementDifferences.map((x, i) => <li key={i}>{x}</li>)}</ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(260px, 1fr))` }}>
        {a.marketSpecific.map((m) => (
          <Card key={m.market}>
            <CardHeader>
              <CardTitle className="text-sm">Específico de {m.market}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">{m.competencies.map((c) => <Badge key={c} variant="secondary" className="font-normal">{c}</Badge>)}</div>
              <p className="text-xs leading-relaxed text-muted-foreground">{m.notes}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recomendações de posicionamento</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-2 pl-4 text-sm leading-relaxed">{a.recommendations.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </CardContent>
      </Card>
    </>
  );
}

export default function ComparisonPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <PageContainer>
      <Suspense fallback={<div className="space-y-8"><HeaderSkeleton /><PageSkeleton rows={2} /></div>}>
        <Content params={params} />
      </Suspense>
    </PageContainer>
  );
}
