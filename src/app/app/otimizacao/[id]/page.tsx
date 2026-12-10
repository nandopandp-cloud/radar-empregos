import { ArrowLeftIcon, DownloadIcon, ShieldCheckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, asc, eq } from "drizzle-orm";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { IntegrationNotice } from "@/components/app/integration-notice";
import { PageContainer } from "@/components/app/page-header";
import { HeaderSkeleton, PageSkeleton } from "@/components/app/page-skeleton";
import { RunProgress } from "@/components/app/run-progress";
import { Meter } from "@/components/app/score";
import { StatusBadge } from "@/components/app/status-badge";
import { ProjectActions } from "@/components/optimization/project-actions";
import { SectionEditor, type SectionView } from "@/components/optimization/section-editor";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { db } from "@/lib/db";
import { optimizationProjects, optimizedSections } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";
import { CONTENT_LANGUAGE_LABELS, CONTENT_LANGUAGES, type ContentLanguage } from "@/lib/labels";
import { effectiveStatus, isStale, STALE_MESSAGE } from "@/lib/runs";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Editor do perfil otimizado" };
export const maxDuration = 300;

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const project = await db.query.optimizationProjects.findFirst({
    where: and(eq(optimizationProjects.id, id), eq(optimizationProjects.userId, user.id)),
    columns: { validation: false },
  });
  if (!project) notFound();
  const rows = await db
    .select()
    .from(optimizedSections)
    .where(and(eq(optimizedSections.projectId, project.id), eq(optimizedSections.userId, user.id)))
    .orderBy(asc(optimizedSections.position), asc(optimizedSections.createdAt));

  const status = effectiveStatus(project.status, project.updatedAt, project.createdAt);
  const projectActive = status === "queued" || status === "running";
  const sections: SectionView[] = rows.map((s) => {
    // A section left "generating" past the function limit was interrupted.
    const stale = s.status === "generating" && isStale(s.updatedAt);
    const orphanPending = s.status === "pending" && !projectActive;
    return {
      id: s.id,
      kind: s.kind,
      label: s.label,
      language: s.language,
      originalText: s.originalText,
      content: s.content,
      details: s.details,
      rationale: s.rationale,
      keywords: s.keywords,
      missingInfo: s.missingInfo,
      status: stale ? "failed" : orphanPending ? "failed" : s.status,
      error: stale ? STALE_MESSAGE : orphanPending ? "Esta seção ainda não foi gerada." : s.error,
    };
  });

  const generating = sections.some((s) => s.status === "generating" || (s.status === "pending" && projectActive));
  const languages = CONTENT_LANGUAGES.filter((l) => l === project.language || sections.some((s) => s.language === l));
  const primary = sections.filter((s) => s.language === project.language);
  const approved = primary.filter((s) => s.status === "approved").length;
  const incomplete = sections.some((s) => s.status === "failed");

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1.5">
        <Link href="/app/otimizacao" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-3" /> Otimização
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{project.name}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <StatusBadge status={status} />
          <span>Criado em {formatDateTime(project.createdAt)}</span>
          <span>· {project.searchIds.length ? `${project.searchIds.length} pesquisa(s) de mercado` : "sem dados de mercado"}</span>
          {project.diagnosticId && (
            <Link href={`/app/diagnostico/${project.diagnosticId}`} className="underline-offset-4 hover:underline">
              · ver diagnóstico
            </Link>
          )}
        </div>
      </div>
      <ProjectActions id={project.id} canRetry={!projectActive && incomplete} />
    </div>
  );

  if (!sections.length) {
    return (
      <>
        <AutoRefresh active={projectActive} />
        {header}
        {projectActive ? (
          <RunProgress
            title="Preparando o perfil otimizado"
            message="Organizando as seções a partir do diagnóstico, do seu histórico e das vagas selecionadas…"
          />
        ) : (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm">
            <p className="font-medium text-destructive">Não foi possível gerar as seções.</p>
            <p className="mt-1 text-muted-foreground">{project.error ?? STALE_MESSAGE}</p>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <AutoRefresh active={generating || projectActive} />
      {header}
      <IntegrationNotice require={["ai"]} />
      {project.error && status === "failed" && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{project.error}</p>
      )}

      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm font-medium">
            {approved} de {primary.length} seções aprovadas em {CONTENT_LANGUAGE_LABELS[project.language].toLowerCase()}
          </p>
          <Meter value={primary.length ? (approved / primary.length) * 100 : 0} className="max-w-md" />
          <p className="text-xs text-muted-foreground">
            Revise cada seção: compare com o original, ajuste o texto e aprove. Depois, valide o resultado.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <a href={`/api/export/${project.id}?lang=${project.language}`}><DownloadIcon /> Exportar</a>
          </Button>
          <Button asChild>
            <Link href={`/app/otimizacao/${project.id}/validacao`}><ShieldCheckIcon /> Validação</Link>
          </Button>
        </div>
      </div>

      <Tabs defaultValue={project.language} className="gap-6">
        {languages.length > 1 && (
          <TabsList>
            {languages.map((l) => (
              <TabsTrigger key={l} value={l}>
                {CONTENT_LANGUAGE_LABELS[l]}
                <span className="ml-1 text-xs text-muted-foreground tabular">{sections.filter((s) => s.language === l).length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        )}
        {languages.map((l) => (
          <TabsContent key={l} value={l}>
            <LanguagePanel sections={sections.filter((s) => s.language === l)} language={l} primary={l === project.language} />
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}

function LanguagePanel({ sections, language, primary }: { sections: SectionView[]; language: ContentLanguage; primary: boolean }) {
  if (!sections.length) {
    return <p className="text-sm text-muted-foreground">Nenhuma seção em {CONTENT_LANGUAGE_LABELS[language].toLowerCase()} ainda.</p>;
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
      <nav aria-label="Seções" className="hidden lg:block">
        <ul className="sticky top-20 space-y-0.5 text-sm">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#s-${s.id}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    s.status === "approved" ? "bg-success" : s.status === "failed" ? "bg-destructive" : s.status === "draft" ? "bg-warning" : "bg-muted-foreground/40",
                  )}
                />
                <span className="truncate">{s.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 space-y-4">
        {!primary && (
          <p className="text-xs text-muted-foreground">
            Versões localizadas: adaptadas ao idioma e ao mercado, sem acrescentar fatos. A validação usa o idioma principal do projeto.
          </p>
        )}
        {sections.map((s) => <SectionEditor key={s.id} section={s} />)}
      </div>
    </div>
  );
}

export default function OptimizationProjectPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <PageContainer className="max-w-7xl">
      <Suspense
        fallback={
          <div className="space-y-8">
            <HeaderSkeleton />
            <PageSkeleton rows={3} />
          </div>
        }
      >
        <Content params={params} />
      </Suspense>
    </PageContainer>
  );
}
