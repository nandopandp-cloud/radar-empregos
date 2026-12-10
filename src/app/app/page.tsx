import { ArrowRightIcon, CheckCircle2Icon, CircleIcon, SparklesIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { and, desc, eq } from "drizzle-orm";
import { PageContainer } from "@/components/app/page-header";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { ScoreRing } from "@/components/app/score";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { DiagnosticResult } from "@/lib/ai/flows/diagnostic";
import type { KeywordInsightData } from "@/lib/ai/flows/market";
import { getProfileBundle, profileProgress } from "@/lib/data/profile";
import { db } from "@/lib/db";
import { jobSearches, marketInsights, optimizationProjects, optimizedSections, profileDiagnostics } from "@/lib/db/schema";
import { firstName, formatDate } from "@/lib/format";
import { SENIORITY_LABELS, WORK_MODEL_LABELS } from "@/lib/labels";
import { nextRecommendedAction } from "@/lib/next-action";
import { effectiveStatus } from "@/lib/runs";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Visão geral" };

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

function greeting() {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

async function Content() {
  const user = await requireUser();
  const [bundle, diagnostics, search, project] = await Promise.all([
    getProfileBundle(user.id),
    db.query.profileDiagnostics.findMany({
      where: eq(profileDiagnostics.userId, user.id),
      orderBy: desc(profileDiagnostics.createdAt),
      limit: 5,
    }),
    db.query.jobSearches.findFirst({
      where: and(eq(jobSearches.userId, user.id), eq(jobSearches.status, "completed")),
      orderBy: desc(jobSearches.createdAt),
    }),
    db.query.optimizationProjects.findFirst({
      where: eq(optimizationProjects.userId, user.id),
      orderBy: desc(optimizationProjects.createdAt),
      columns: { validation: false },
    }),
  ]);
  const [insight, sections] = await Promise.all([
    search
      ? db.query.marketInsights.findFirst({
          where: and(eq(marketInsights.userId, user.id), eq(marketInsights.searchId, search.id), eq(marketInsights.kind, "keywords")),
        })
      : null,
    project
      ? db
          .select({ status: optimizedSections.status, updatedAt: optimizedSections.updatedAt })
          .from(optimizedSections)
          .where(and(eq(optimizedSections.projectId, project.id), eq(optimizedSections.language, project.language)))
      : [],
  ]);

  const { profile, objectives } = bundle;
  const progress = profileProgress(bundle);
  const lastDiag = diagnostics.find((d) => d.status === "completed") ?? null;
  const result = lastDiag?.result as DiagnosticResult | null;
  const diagRunning = diagnostics.some((d) => ["queued", "running"].includes(effectiveStatus(d.status, d.startedAt, d.createdAt)));
  const keywordData = insight?.data as KeywordInsightData | undefined;
  const approved = sections.filter((s) => s.status === "approved").length;

  const action = nextRecommendedAction({
    onboardingDone: Boolean(profile?.onboardingCompletedAt),
    profilePercent: progress.percent,
    hasDiagnostic: Boolean(lastDiag),
    diagnosticRunning: diagRunning,
    hasMarketSearch: Boolean(search),
    latestDiagnosticUsesMarket: Boolean(lastDiag?.jobSearchId),
    latestDiagnosticId: lastDiag?.id ?? null,
    project: project
      ? {
          id: project.id,
          total: sections.length,
          approved,
          validated: Boolean(project.validatedAt),
          validationOutdated: Boolean(project.validatedAt && sections.some((s) => s.updatedAt > project.validatedAt!)),
        }
      : null,
  });

  const recommendations = (result?.recommendations ?? [])
    .slice()
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority])
    .slice(0, 4);

  const checklist = [
    { label: "Dados pessoais", done: progress.personal, href: "/app/perfil?tab=dados" },
    { label: "Objetivos de carreira", done: progress.objectives, href: "/app/perfil?tab=objetivos" },
    { label: "Experiências", done: progress.experiences, href: "/app/perfil?tab=experiencias" },
    { label: "Ao menos 5 competências", done: progress.skills, href: "/app/perfil?tab=formacao" },
    { label: "Entrevista guiada", done: progress.interview, href: "/app/perfil?tab=entrevista" },
  ];

  return (
    <>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">
          {greeting()}
          {firstName(profile?.fullName ?? user.name) ? `, ${firstName(profile?.fullName ?? user.name)}` : ""}
        </h1>
        <p className="text-sm text-muted-foreground">
          {profile?.currentTitle ? `${profile.currentTitle}${profile.city || profile.country ? " · " : ""}` : ""}
          {[profile?.city, profile?.country].filter(Boolean).join(", ")}
          {!profile?.currentTitle && !profile?.country ? "Vamos construir um perfil coerente com as vagas em que você quer ser encontrado." : ""}
        </p>
      </div>

      <Card className="border-brand/25 bg-brand-soft/40">
        <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand text-white">
              <SparklesIcon className="size-4" />
            </span>
            <div className="space-y-0.5">
              <p className="text-xs font-medium uppercase tracking-wider text-brand">Próxima ação recomendada</p>
              <p className="font-medium">{action.title}</p>
              <p className="max-w-2xl text-sm text-muted-foreground">{action.description}</p>
            </div>
          </div>
          <Button asChild className="shrink-0">
            <Link href={action.href}>
              {action.cta} <ArrowRightIcon />
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Perfil profissional</CardTitle>
            <CardDescription>{progress.percent}% completo</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5">
              {checklist.map((c) => (
                <li key={c.label}>
                  <Link href={c.href} className="flex items-center gap-2 text-sm hover:underline">
                    {c.done ? <CheckCircle2Icon className="size-4 text-success" /> : <CircleIcon className="size-4 text-muted-foreground/50" />}
                    <span className={cn(!c.done && "text-muted-foreground")}>{c.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">
              {bundle.experiences.length} experiência(s) · {bundle.skills.length} competência(s) · {bundle.facts.length} fato(s) confirmado(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Objetivos</CardTitle>
            <CardDescription>Onde você quer ser encontrado</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {objectives && objectives.targetRoles.length ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {objectives.targetRoles.map((r) => <Badge key={r} variant="secondary" className="font-normal">{r}</Badge>)}
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                  {objectives.seniority && (<><dt className="text-muted-foreground">Senioridade</dt><dd>{SENIORITY_LABELS[objectives.seniority]}</dd></>)}
                  {objectives.countries.length > 0 && (<><dt className="text-muted-foreground">Países</dt><dd>{objectives.countries.join(", ")}</dd></>)}
                  {objectives.workModels.length > 0 && (<><dt className="text-muted-foreground">Modelo</dt><dd>{objectives.workModels.map((w) => WORK_MODEL_LABELS[w]).join(", ")}</dd></>)}
                  {objectives.areas.length > 0 && (<><dt className="text-muted-foreground">Áreas</dt><dd>{objectives.areas.join(", ")}</dd></>)}
                </dl>
              </>
            ) : (
              <p className="text-muted-foreground">
                Nenhum objetivo definido. <Link href="/app/perfil?tab=objetivos" className="text-foreground underline underline-offset-4">Definir agora</Link>
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Indicador de qualidade</CardTitle>
            <CardDescription>{lastDiag ? `Último diagnóstico em ${formatDate(lastDiag.createdAt)}` : "Ainda sem diagnóstico"}</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-5">
            <ScoreRing value={lastDiag?.score ?? null} size={88} />
            <div className="space-y-2 text-xs text-muted-foreground">
              <p>Mede clareza, completude e aderência aos seus objetivos — não é uma métrica do LinkedIn.</p>
              <Link href={lastDiag ? `/app/diagnostico/${lastDiag.id}` : "/app/diagnostico"} className="font-medium text-foreground underline-offset-4 hover:underline">
                {lastDiag ? "Ver composição" : "Fazer diagnóstico"}
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Principais oportunidades</CardTitle>
            <CardDescription>{result ? "Do último diagnóstico, por prioridade" : "Aparecem após o primeiro diagnóstico"}</CardDescription>
          </CardHeader>
          <CardContent>
            {recommendations.length ? (
              <ol className="space-y-3">
                {recommendations.map((r, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-medium tabular">{i + 1}</span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium">{r.title}</p>
                      <p className="text-xs text-muted-foreground">{r.action}</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">Sem recomendações por enquanto.</p>
            )}
            {result?.summary && <p className="mt-4 border-t pt-3 text-xs leading-relaxed text-muted-foreground">{result.summary}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mercado</CardTitle>
            <CardDescription>
              {search
                ? `${search.role} · ${search.country} · ${search.listingsCount} vagas reais · ${formatDate(search.completedAt ?? search.createdAt)}`
                : "Nenhuma pesquisa concluída"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {keywordData && keywordData.keywords.length ? (
              <>
                <ul className="space-y-1.5">
                  {keywordData.keywords.slice(0, 8).map((k) => (
                    <li key={k.canonical} className="flex items-center gap-3 text-sm">
                      <span className="min-w-0 flex-1 truncate">{k.canonical}</span>
                      <span className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.round(k.frequency * 100)}%` }} />
                      </span>
                      <span className="w-14 text-right text-xs tabular text-muted-foreground">
                        {k.listingCount}/{keywordData.sampleSize}
                      </span>
                    </li>
                  ))}
                </ul>
                <Link href={`/app/mercado/${search!.id}`} className="mt-4 inline-block text-xs font-medium underline-offset-4 hover:underline">
                  Ver todas as palavras-chave
                </Link>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {search ? "Sem palavras-chave extraídas nesta pesquisa." : "Pesquise vagas reais para descobrir os termos mais pedidos."}{" "}
                <Link href="/app/mercado" className="text-foreground underline underline-offset-4">Pesquisar mercado</Link>
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export default function Dashboard() {
  return (
    <PageContainer>
      <Suspense
        fallback={
          <div className="space-y-8">
            <Skeleton className="h-8 w-72" />
            <Skeleton className="h-24 rounded-xl" />
            <PageSkeleton rows={1} />
          </div>
        }
      >
        <Content />
      </Suspense>
    </PageContainer>
  );
}
