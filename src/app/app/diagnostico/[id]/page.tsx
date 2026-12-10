import { ArrowLeftIcon, SparklesIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, eq } from "drizzle-orm";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { PageContainer } from "@/components/app/page-header";
import { HeaderSkeleton, PageSkeleton } from "@/components/app/page-skeleton";
import { RunProgress } from "@/components/app/run-progress";
import { Meter, ScoreBreakdownList, ScoreRing } from "@/components/app/score";
import { StatusBadge } from "@/components/app/status-badge";
import { DiagnosticActions } from "@/components/diagnostic/diagnostic-actions";
import { BasisBadge, Checklist, FindingList, TermChips } from "@/components/diagnostic/findings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { DiagnosticResult } from "@/lib/ai/flows/diagnostic";
import { db } from "@/lib/db";
import { linkedinProfiles, profileDiagnostics } from "@/lib/db/schema";
import { formatDate, formatDateTime } from "@/lib/format";
import { checkProfileText, type ProfileSource } from "@/lib/linkedin/input-check";
import { effectiveStatus, STALE_MESSAGE } from "@/lib/runs";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Resultado do diagnóstico" };
export const maxDuration = 300;

const SECTION_LABEL: Record<string, string> = {
  headline: "Headline",
  about: "Sobre",
  experience: "Experiências",
  skills: "Competências",
  featured: "Em destaque",
  complementary: "Complementares",
};
const PRIORITY = {
  high: { label: "Alta", className: "bg-destructive/10 text-destructive" },
  medium: { label: "Média", className: "bg-warning-soft text-[oklch(0.5_0.12_70)]" },
  low: { label: "Baixa", className: "bg-muted text-muted-foreground" },
} as const;

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const diag = await db.query.profileDiagnostics.findFirst({
    where: and(eq(profileDiagnostics.id, id), eq(profileDiagnostics.userId, user.id)),
  });
  if (!diag) notFound();
  const snapshot = await db.query.linkedinProfiles.findFirst({
    where: and(eq(linkedinProfiles.id, diag.linkedinProfileId), eq(linkedinProfiles.userId, user.id)),
    columns: { url: true, source: true, rawText: true },
  });
  const status = effectiveStatus(diag.status, diag.startedAt, diag.createdAt);

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1.5">
        <Link href="/app/diagnostico" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-3" /> Diagnósticos
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Diagnóstico de {formatDate(diag.createdAt)}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <StatusBadge status={status} />
          {snapshot?.url && (
            <a href={snapshot.url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
              Perfil no LinkedIn
            </a>
          )}
        </div>
      </div>
      <DiagnosticActions id={diag.id} status={status} jobSearchId={diag.jobSearchId} />
    </div>
  );

  if (status === "queued" || status === "running") {
    const step = !diag.progress || diag.progress.includes("fila") ? 0 : diag.progress.includes("estruturando") ? 0 : diag.progress.includes("indicador") ? 2 : 1;
    return (
      <>
        <AutoRefresh active />
        {header}
        <RunProgress
          title="Analisando seu perfil"
          message={diag.progress}
          steps={["Leitura do perfil", "Avaliação por seção", "Indicador de qualidade", "Recomendações"]}
          currentStep={step}
        />
      </>
    );
  }
  if (status === "failed" || !diag.result || !diag.scoreBreakdown) {
    return (
      <>
        {header}
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle>Não foi possível concluir o diagnóstico</CardTitle>
            <CardDescription>{diag.error ?? STALE_MESSAGE}</CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }

  const r = diag.result as DiagnosticResult;
  const recs = [...r.recommendations].sort((a, b) => ["high", "medium", "low"].indexOf(a.priority) - ["high", "medium", "low"].indexOf(b.priority));

  return (
    <>
      {header}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Indicador de qualidade</CardTitle>
            <CardDescription>Composição transparente — veja os critérios ao lado.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ScoreRing value={diag.score} size={112} label="de 100" />
            <p className="text-sm leading-relaxed text-muted-foreground">{r.summary}</p>
            {r.market && (
              <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                Referência de mercado: {r.market.sampleSize} vagas ({r.market.searches.map((s) => `${s.role} · ${s.country} · ${formatDate(s.date)}`).join("; ")}).
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Como a nota foi calculada</CardTitle>
          </CardHeader>
          <CardContent>
            <ScoreBreakdownList breakdown={diag.scoreBreakdown} />
          </CardContent>
        </Card>
      </div>

      {snapshot && <AnalyzedMaterial source={snapshot.source} rawText={snapshot.rawText} />}

      <Card>
        <CardHeader>
          <CardTitle>Recomendações priorizadas</CardTitle>
          <CardDescription>Comece pelas de prioridade alta. Cada uma indica se vem de fato, inferência ou dados de mercado.</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="divide-y">
            {recs.map((rec, i) => (
              <li key={i} className="grid gap-2 py-4 sm:grid-cols-[110px_1fr]">
                <div className="flex items-start gap-2 sm:flex-col">
                  <Badge variant="secondary" className={`border-0 ${PRIORITY[rec.priority].className}`}>
                    Prioridade {PRIORITY[rec.priority].label.toLowerCase()}
                  </Badge>
                  <span className="text-xs text-muted-foreground">{rec.section}</span>
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    {rec.title} <BasisBadge basis={rec.basis} />
                  </p>
                  <p className="text-sm">{rec.action}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">{rec.rationale}</p>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {r.sections.map((s) => (
          <Card key={s.key} className="gap-3">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">{SECTION_LABEL[s.key] ?? s.key}</CardTitle>
                <span className="text-sm font-semibold tabular">{Math.round(s.score * 10) / 10}<span className="text-muted-foreground">/10</span></span>
              </div>
              <Meter value={s.score * 10} />
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="leading-relaxed text-muted-foreground">{s.assessment}</p>
              {s.strengths.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-medium text-success">Funciona</p>
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed">{s.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              )}
              {s.weaknesses.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-medium text-destructive">Precisa melhorar</p>
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed">{s.weaknesses.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Pontos fortes</CardTitle></CardHeader>
          <CardContent><FindingList items={r.strengths} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Pontos fracos</CardTitle></CardHeader>
          <CardContent><FindingList items={r.weaknesses} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Problemas de posicionamento</CardTitle></CardHeader>
          <CardContent><FindingList items={r.positioningIssues} empty="Nenhum problema de posicionamento identificado." /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Inconsistências</CardTitle><CardDescription>Entre o LinkedIn e o seu histórico profissional.</CardDescription></CardHeader>
          <CardContent><FindingList items={r.inconsistencies} empty="Nenhuma inconsistência encontrada." /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Informações ausentes</CardTitle></CardHeader>
          <CardContent><FindingList items={r.missing} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Oportunidades</CardTitle></CardHeader>
          <CardContent><FindingList items={r.opportunities} /></CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Completude</CardTitle>
            <CardDescription>Verificação objetiva das seções preenchidas.</CardDescription>
          </CardHeader>
          <CardContent><Checklist items={r.completenessItems} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Foto e banner</CardTitle>
            <CardDescription>Orientação qualitativa — as imagens não são analisadas.</CardDescription>
          </CardHeader>
          <CardContent><p className="text-sm leading-relaxed">{r.photoBannerGuidance}</p></CardContent>
        </Card>
      </div>

      {r.keywordCoverage && (
        <Card>
          <CardHeader>
            <CardTitle>Palavras-chave do mercado no seu perfil</CardTitle>
            <CardDescription>
              {r.keywordCoverage.matched.length} de {r.keywordCoverage.considered} termos mais frequentes nas vagas analisadas.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Presentes</p>
              <TermChips terms={r.keywordCoverage.matched} tone="ok" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Ausentes (adicione somente se forem verdadeiras)</p>
              <TermChips terms={r.keywordCoverage.missing} tone="missing" />
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium">Próximo passo: gerar a versão otimizada</p>
          <p className="text-sm text-muted-foreground">Usaremos este diagnóstico, seu histórico e as vagas pesquisadas. Concluído em {formatDateTime(diag.completedAt)}.</p>
        </div>
        <Button asChild>
          <Link href={`/app/otimizacao?diagnostico=${diag.id}`}>
            <SparklesIcon /> Otimizar perfil
          </Link>
        </Button>
      </div>
    </>
  );
}

const MATERIAL_LABEL: Record<string, string> = {
  export: "Exportação oficial de dados do LinkedIn",
  pdf: "PDF enviado",
  paste: "Conteúdo colado",
  resume: "Currículo importado",
  manual: "Preenchimento manual",
};

/** Shows exactly what the analysis read, so a wrong file is obvious. */
function AnalyzedMaterial({ source, rawText }: { source: string; rawText: string }) {
  const check = checkProfileText(rawText, source as ProfileSource);
  return (
    <Collapsible className={cn("rounded-xl border bg-card", !check.ok && "border-warning/50 bg-warning-soft/40")}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="space-y-0.5">
          <p className="text-sm font-medium">Material analisado</p>
          <p className="text-xs text-muted-foreground">
            {MATERIAL_LABEL[source] ?? source} · {check.chars.toLocaleString("pt-BR")} caracteres lidos
            {check.sections.length ? ` · seções identificadas: ${check.sections.length}` : " · nenhuma seção do LinkedIn identificada"}
          </p>
        </div>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm">Ver texto lido</Button>
        </CollapsibleTrigger>
      </div>
      {!check.ok && (
        <p className="border-t border-warning/40 px-5 py-3 text-sm">
          <strong>Este diagnóstico partiu de um material incompleto.</strong> {check.reason} Os pontos marcados como ausentes podem
          existir no seu LinkedIn — exclua este diagnóstico e gere outro com a exportação do perfil.
        </p>
      )}
      <CollapsibleContent>
        <pre className="max-h-96 overflow-auto border-t bg-muted/30 px-5 py-4 font-sans text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
          {rawText}
        </pre>
      </CollapsibleContent>
    </Collapsible>
  );
}

export default function DiagnosticResultPage({ params }: { params: Promise<{ id: string }> }) {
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
