import { AlertTriangleIcon, ArrowLeftIcon, ArrowRightIcon, CheckCircle2Icon, DownloadIcon, ShieldCheckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, asc, eq } from "drizzle-orm";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { CopyButton } from "@/components/app/copy-button";
import { IntegrationNotice } from "@/components/app/integration-notice";
import { PageContainer } from "@/components/app/page-header";
import { HeaderSkeleton, PageSkeleton } from "@/components/app/page-skeleton";
import { RunProgress } from "@/components/app/run-progress";
import { ScoreBreakdownList, ScoreRing } from "@/components/app/score";
import { TermChips } from "@/components/diagnostic/findings";
import { ValidateButton } from "@/components/optimization/project-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { ValidationData } from "@/lib/ai/flows/validation";
import { db } from "@/lib/db";
import { optimizationProjects, optimizedSections } from "@/lib/db/schema";
import { renderProfileMarkdown } from "@/lib/export";
import { formatDate, formatDateTime } from "@/lib/format";
import { CONTENT_LANGUAGE_LABELS } from "@/lib/labels";
import { effectiveStatus, STALE_MESSAGE } from "@/lib/runs";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Validação do perfil" };
export const maxDuration = 300;

const CRITERIA_EXPLAINED = [
  ["Cobertura de palavras-chave", "30%", "cálculo objetivo sobre as vagas analisadas, ponderado pela frequência"],
  ["Competências obrigatórias", "20%", "cálculo objetivo: competências majoritariamente obrigatórias nas vagas"],
  ["Qualidade das descrições", "15%", "rubrica da IA"],
  ["Clareza do posicionamento", "10%", "rubrica da IA"],
  ["Compatibilidade de senioridade", "10%", "rubrica da IA"],
  ["Consistência da narrativa", "10%", "rubrica da IA"],
  ["Adequação aos mercados", "5%", "rubrica da IA"],
] as const;

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const project = await db.query.optimizationProjects.findFirst({
    where: and(eq(optimizationProjects.id, id), eq(optimizationProjects.userId, user.id)),
  });
  if (!project) notFound();
  const sections = (
    await db
      .select()
      .from(optimizedSections)
      .where(and(eq(optimizedSections.projectId, project.id), eq(optimizedSections.userId, user.id), eq(optimizedSections.language, project.language)))
      .orderBy(asc(optimizedSections.position), asc(optimizedSections.createdAt))
  ).filter((s) => s.content.trim() || s.details);

  const vStatus = project.validationStatus ? effectiveStatus(project.validationStatus, project.updatedAt, project.createdAt) : null;
  const raw = project.validation as (ValidationData & { error?: undefined }) | { error: string } | null;
  const data = raw && !("error" in raw && raw.error) ? (raw as ValidationData) : null;
  const failure = vStatus === "failed" ? (raw && "error" in raw && raw.error ? raw.error : STALE_MESSAGE) : null;
  const approved = sections.filter((s) => s.status === "approved").length;
  const exportText = renderProfileMarkdown({ name: project.name, language: project.language, sections });
  const running = vStatus === "queued" || vStatus === "running";
  const stale = Boolean(data && project.validatedAt && sections.some((s) => s.updatedAt > project.validatedAt!));

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1.5">
        <Link href={`/app/otimizacao/${project.id}`} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-3" /> Editor
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-balance">Validação · {project.name}</h1>
        <p className="text-sm text-muted-foreground">
          {CONTENT_LANGUAGE_LABELS[project.language]} · {approved} de {sections.length} seções aprovadas
          {project.validatedAt ? ` · validado em ${formatDateTime(project.validatedAt)}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={exportText} label="Copiar tudo" />
        <Button variant="outline" size="sm" asChild>
          <a href={`/api/export/${project.id}?lang=${project.language}`}><DownloadIcon /> Markdown</a>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <a href={`/api/export/${project.id}?lang=${project.language}&format=txt`}><DownloadIcon /> Texto</a>
        </Button>
      </div>
    </div>
  );

  return (
    <>
      <AutoRefresh active={running} />
      {header}
      <IntegrationNotice require={["ai"]} />

      {running ? (
        <RunProgress
          title="Validando o perfil otimizado"
          message="Comparando original e otimizado com o seu histórico e com as vagas analisadas, e auditando afirmações sem respaldo…"
        />
      ) : !data ? (
        <Card>
          <CardHeader>
            <CardTitle>Compare antes e depois</CardTitle>
            <CardDescription>
              Um indicador de aderência ponderado, com critérios explícitos. Ele mede a coerência do texto com seus objetivos e
              com as vagas — não é uma métrica oficial do LinkedIn nem uma probabilidade de contratação.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {failure && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{failure}</p>
            )}
            <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {CRITERIA_EXPLAINED.map(([label, weight, how]) => (
                <li key={label} className="flex gap-2">
                  <span className="w-10 shrink-0 font-medium tabular text-muted-foreground">{weight}</span>
                  <span>
                    {label} <span className="text-xs text-muted-foreground">— {how}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              Sem pesquisa de mercado no projeto, os critérios objetivos são omitidos e os pesos restantes são normalizados.
            </p>
            <ValidateButton id={project.id} disabled={!sections.length} label={failure ? "Tentar novamente" : "Validar perfil otimizado"} />
            {!sections.length && <p className="text-xs text-muted-foreground">Gere as seções no editor antes de validar.</p>}
          </CardContent>
        </Card>
      ) : (
        <Result data={data} stale={stale} projectId={project.id} />
      )}

      {sections.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Antes e depois, seção por seção</h2>
          <div className="space-y-2">
            {sections.map((s) => (
              <Collapsible key={s.id} className="rounded-xl border bg-card">
                <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left">
                  <span className="flex min-w-0 items-center gap-2">
                    {s.status === "approved" ? (
                      <CheckCircle2Icon className="size-4 shrink-0 text-success" />
                    ) : (
                      <span className="size-4 shrink-0 rounded-full border-2 border-muted-foreground/30" />
                    )}
                    <span className="truncate text-sm font-medium">{s.label}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{s.status === "approved" ? "Aprovada" : "Não aprovada"}</span>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="grid border-t lg:grid-cols-2">
                    <div className="space-y-1.5 border-b p-5 lg:border-r lg:border-b-0">
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Antes</p>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                        {s.originalText.trim() || "Seção vazia ou ausente."}
                      </p>
                    </div>
                    <div className="space-y-1.5 p-5">
                      <p className="text-xs font-medium uppercase tracking-wider text-brand">Depois</p>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{s.content || "Ver recomendações estruturadas no editor."}</p>
                    </div>
                  </div>
                  {s.rationale && (
                    <p className="border-t bg-muted/20 px-5 py-3 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">Justificativa: </span>
                      {s.rationale}
                    </p>
                  )}
                </CollapsibleContent>
              </Collapsible>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function Result({ data, stale, projectId }: { data: ValidationData; stale: boolean; projectId: string }) {
  const delta = data.after.total - data.before.total;
  return (
    <>
      {stale && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning-soft/50 px-4 py-3 text-sm">
          <span>Houve edições depois da última validação. Revalide para atualizar o comparativo.</span>
          <ValidateButton id={projectId} label="Revalidar" />
        </div>
      )}
      <Card>
        <CardContent className="grid gap-8 pt-6 md:grid-cols-[auto_1fr]">
          <div className="flex items-center gap-4">
            <div className="text-center">
              <ScoreRing value={data.before.total} label="antes" />
            </div>
            <ArrowRightIcon className="size-5 text-muted-foreground" />
            <div className="text-center">
              <ScoreRing value={data.after.total} label="depois" size={112} />
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">Indicador de aderência</h2>
              <Badge
                variant="secondary"
                className={cn("border-0 tabular", delta > 0 ? "bg-success-soft text-success" : delta < 0 ? "bg-destructive/10 text-destructive" : "")}
              >
                {delta > 0 ? "+" : ""}
                {delta} pontos
              </Badge>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">{data.ai.summary}</p>
            {data.market ? (
              <p className="text-xs text-muted-foreground">
                Base de mercado: {data.market.sampleSize} vagas reais —{" "}
                {data.market.searches.map((s) => `${s.role} (${s.country}, ${formatDate(s.date)})`).join("; ")}.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Sem pesquisa de mercado: avaliado apenas com critérios qualitativos.</p>
            )}
            {!stale && <ValidateButton id={projectId} label="Revalidar" />}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Composição do indicador</CardTitle>
            <CardDescription>Valor riscado: perfil original. Em destaque: perfil otimizado.</CardDescription>
          </CardHeader>
          <CardContent>
            <ScoreBreakdownList breakdown={data.after} compareTo={data.before} />
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheckIcon className="size-4" /> Auditoria de veracidade
              </CardTitle>
              <CardDescription>Afirmações do texto otimizado sem respaldo no seu histórico.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.ai.unsupportedClaims.length ? (
                <ul className="space-y-3">
                  {data.ai.unsupportedClaims.map((c, i) => (
                    <li key={i} className="flex gap-2.5 text-sm">
                      <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-[oklch(0.55_0.13_70)]" />
                      <div className="space-y-0.5">
                        <p>
                          <span className="font-medium">{c.section}:</span> “{c.claim}”
                        </p>
                        <p className="text-xs text-muted-foreground">{c.reason}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-2 text-sm text-success">
                  <CheckCircle2Icon className="size-4" /> Nenhuma afirmação sem respaldo encontrada.
                </p>
              )}
            </CardContent>
          </Card>
          {data.keywords && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Palavras-chave</CardTitle>
                <CardDescription>
                  {data.keywords.before.matched.length} → {data.keywords.after.matched.length} das {data.keywords.after.considered} mais
                  frequentes nas vagas.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Incorporadas na otimização</p>
                  {data.keywords.incorporated.length ? <TermChips terms={data.keywords.incorporated} tone="ok" /> : <p className="text-sm text-muted-foreground">Nenhuma nova.</p>}
                </div>
                {data.keywords.after.missing.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Ainda ausentes — inclua apenas se forem verdadeiras para você</p>
                    <TermChips terms={data.keywords.after.missing} tone="missing" />
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

export default function ValidationPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <PageContainer>
      <Suspense
        fallback={
          <div className="space-y-8">
            <HeaderSkeleton />
            <PageSkeleton rows={2} />
          </div>
        }
      >
        <Content params={params} />
      </Suspense>
    </PageContainer>
  );
}
