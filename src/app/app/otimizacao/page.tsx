import { ChevronRightIcon, GaugeIcon, WandSparklesIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { and, desc, eq } from "drizzle-orm";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { IntegrationNotice } from "@/components/app/integration-notice";
import { PageContainer, PageHeader, SectionTitle } from "@/components/app/page-header";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { StatusBadge } from "@/components/app/status-badge";
import { ProjectForm } from "@/components/optimization/project-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { listCompletedSearches } from "@/lib/data/market";
import { db } from "@/lib/db";
import { optimizationProjects, optimizedSections, professionalProfiles, profileDiagnostics } from "@/lib/db/schema";
import { integrations } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import { CONTENT_LANGUAGE_LABELS } from "@/lib/labels";
import { effectiveStatus } from "@/lib/runs";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Otimização do perfil" };
export const maxDuration = 300;

type SearchParams = Promise<{ diagnostico?: string | string[] }>;

async function Content({ searchParams }: { searchParams: SearchParams }) {
  const [{ diagnostico }, user] = await Promise.all([searchParams, requireUser()]);
  const [diagnostics, searches, projects, profile, sections] = await Promise.all([
    db.query.profileDiagnostics.findMany({
      where: and(eq(profileDiagnostics.userId, user.id), eq(profileDiagnostics.status, "completed")),
      orderBy: desc(profileDiagnostics.createdAt),
      columns: { id: true, score: true, createdAt: true, jobSearchId: true },
      limit: 20,
    }),
    listCompletedSearches(user.id),
    db.query.optimizationProjects.findMany({
      where: eq(optimizationProjects.userId, user.id),
      orderBy: desc(optimizationProjects.createdAt),
      columns: { validation: false },
      limit: 30,
    }),
    db.query.professionalProfiles.findFirst({
      where: eq(professionalProfiles.userId, user.id),
      columns: { defaultContentLanguage: true },
    }),
    db
      .select({ projectId: optimizedSections.projectId, status: optimizedSections.status, language: optimizedSections.language })
      .from(optimizedSections)
      .where(eq(optimizedSections.userId, user.id)),
  ]);

  const requested = typeof diagnostico === "string" ? diagnostico : undefined;
  const chosen = diagnostics.find((d) => d.id === requested) ?? diagnostics[0];
  const running = projects.some((p) => ["queued", "running"].includes(effectiveStatus(p.status, p.updatedAt, p.createdAt)));
  const counts = (p: (typeof projects)[number]) => {
    const own = sections.filter((s) => s.projectId === p.id && s.language === p.language);
    return { total: own.length, approved: own.filter((s) => s.status === "approved").length };
  };

  return (
    <>
      <AutoRefresh active={running} />
      <IntegrationNotice require={["ai"]} />
      <Card>
        <CardHeader>
          <CardTitle>Novo projeto de otimização</CardTitle>
          <CardDescription>
            Headline, sobre, experiências e competências reescritos a partir do seu histórico confirmado e das vagas
            analisadas. Nada é publicado: você revisa, edita e aprova cada seção.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {diagnostics.length ? (
            <ProjectForm
              key={chosen?.id}
              aiReady={integrations().ai}
              diagnostics={diagnostics.map((d) => ({ id: d.id, label: `${formatDateTime(d.createdAt)} · indicador ${d.score ?? "—"}/100` }))}
              defaultDiagnosticId={chosen?.id}
              defaultSearchIds={chosen?.jobSearchId ? [chosen.jobSearchId] : []}
              defaultLanguage={profile?.defaultContentLanguage ?? "pt"}
              searches={searches
                .filter((s) => s.listingsCount > 0)
                .map((s) => ({ id: s.id, label: `${s.role} · ${s.country} · ${s.listingsCount} vagas · ${formatDateTime(s.completedAt)}` }))}
            />
          ) : (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon"><GaugeIcon /></EmptyMedia>
                <EmptyTitle>Comece por um diagnóstico</EmptyTitle>
                <EmptyDescription>
                  A otimização parte do seu perfil atual. Execute um diagnóstico para registrar o texto original e as
                  prioridades de melhoria.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button asChild size="sm"><Link href="/app/diagnostico">Fazer diagnóstico</Link></Button>
              </EmptyContent>
            </Empty>
          )}
        </CardContent>
      </Card>

      <section className="space-y-3">
        <SectionTitle title="Projetos" description="Cada projeto guarda as versões geradas, suas edições e aprovações." />
        {projects.length ? (
          <ul className="divide-y rounded-xl border bg-card">
            {projects.map((p) => {
              const status = effectiveStatus(p.status, p.updatedAt, p.createdAt);
              const c = counts(p);
              return (
                <li key={p.id}>
                  <Link href={`/app/otimizacao/${p.id}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted/40">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                      <WandSparklesIcon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {CONTENT_LANGUAGE_LABELS[p.language]} · {c.approved}/{c.total} seções aprovadas
                        {p.validatedAt ? " · validado" : ""}
                      </p>
                    </div>
                    <StatusBadge status={status} />
                    <ChevronRightIcon className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            Nenhum projeto criado ainda.
          </p>
        )}
      </section>
    </>
  );
}

export default function OptimizationPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Inteligência"
        title="Otimização do perfil"
        description="Versões mais claras e estratégicas de cada seção do LinkedIn, sempre fiéis ao que você realmente fez."
      />
      <Suspense fallback={<PageSkeleton rows={2} />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </PageContainer>
  );
}
