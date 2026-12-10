import { ChevronRightIcon, GlobeIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { and, desc, eq } from "drizzle-orm";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { IntegrationNotice } from "@/components/app/integration-notice";
import { PageContainer, PageHeader, SectionTitle } from "@/components/app/page-header";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { StatusBadge } from "@/components/app/status-badge";
import { ComparisonForm, SearchForm } from "@/components/market/search-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { db } from "@/lib/db";
import { careerObjectives, jobSearches, marketInsights } from "@/lib/db/schema";
import { integrations } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import { SENIORITY_LABELS } from "@/lib/labels";
import { effectiveStatus } from "@/lib/runs";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Pesquisa de mercado" };
export const maxDuration = 300;

async function Content() {
  const user = await requireUser();
  const [searches, comparisons, objectives] = await Promise.all([
    db.select().from(jobSearches).where(eq(jobSearches.userId, user.id)).orderBy(desc(jobSearches.createdAt)).limit(30),
    db
      .select()
      .from(marketInsights)
      .where(and(eq(marketInsights.userId, user.id), eq(marketInsights.kind, "comparison")))
      .orderBy(desc(marketInsights.createdAt))
      .limit(10),
    db.query.careerObjectives.findFirst({ where: eq(careerObjectives.userId, user.id) }),
  ]);
  const withStatus = searches.map((s) => ({ ...s, eff: effectiveStatus(s.status, s.startedAt, s.createdAt) }));
  const running = withStatus.some((s) => s.eff === "queued" || s.eff === "running") || comparisons.some((c) => c.status === "queued" || c.status === "running");
  const completed = withStatus.filter((s) => s.eff === "completed" && s.listingsCount > 0);

  return (
    <>
      <AutoRefresh active={running} intervalMs={4000} />
      <IntegrationNotice require={["ai"]} />
      <Card>
        <CardHeader>
          <CardTitle>Nova pesquisa</CardTitle>
          <CardDescription>
            Pesquisamos vagas publicadas em fontes públicas (LinkedIn Jobs, Indeed, Glassdoor, Wellfound, páginas de carreira…),
            lemos cada anúncio e extraímos requisitos. Só entram vagas com link verificado.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SearchForm
            aiReady={integrations().ai}
            defaults={{
              role: objectives?.targetRoles[0] ?? "",
              country: objectives?.countries[0] ?? "",
              seniority: objectives?.seniority ?? null,
              roles: objectives?.targetRoles ?? [],
            }}
          />
        </CardContent>
      </Card>

      <section className="space-y-3">
        <SectionTitle title="Pesquisas" description="Cada análise informa a quantidade de vagas e a data da pesquisa." />
        {withStatus.length ? (
          <ul className="divide-y rounded-xl border bg-card">
            {withStatus.map((s) => (
              <li key={s.id}>
                <Link href={`/app/mercado/${s.id}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted/40">
                  <GlobeIcon className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {s.role} · {s.country}
                      {s.city ? ` · ${s.city}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(s.createdAt)}
                      {s.seniority ? ` · ${SENIORITY_LABELS[s.seniority]}` : ""}
                      {s.eff === "completed" ? ` · ${s.listingsCount} vagas` : ""}
                    </p>
                  </div>
                  <StatusBadge status={s.eff} />
                  <ChevronRightIcon className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon"><GlobeIcon /></EmptyMedia>
              <EmptyTitle>Nenhuma pesquisa ainda</EmptyTitle>
              <EmptyDescription>Comece pelo cargo e país prioritários dos seus objetivos.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>

      <section className="space-y-3">
        <SectionTitle title="Comparação entre mercados" description="Compare nomenclaturas, competências e requisitos entre países (ex.: Portugal, Espanha e Brasil)." />
        <Card>
          <CardContent className="space-y-5 pt-6">
            {completed.length >= 2 ? (
              <ComparisonForm searches={completed.map((s) => ({ id: s.id, label: `${s.role} · ${s.country} (${s.listingsCount} vagas)` }))} />
            ) : (
              <p className="text-sm text-muted-foreground">Conclua ao menos duas pesquisas com vagas para comparar mercados.</p>
            )}
            {comparisons.length > 0 && (
              <ul className="divide-y rounded-lg border">
                {comparisons.map((c) => (
                  <li key={c.id}>
                    <Link href={`/app/mercado/comparar/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/40">
                      <span>
                        Comparação de {formatDateTime(c.createdAt)}
                        {c.sampleSize ? <span className="text-muted-foreground"> · {c.sampleSize} vagas</span> : null}
                      </span>
                      <StatusBadge status={c.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </>
  );
}

export default function MarketPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Inteligência"
        title="Pesquisa de mercado"
        description="Como as empresas estão contratando profissionais como você — medido em vagas reais, com link para cada fonte."
      />
      <Suspense fallback={<PageSkeleton rows={2} />}>
        <Content />
      </Suspense>
    </PageContainer>
  );
}
