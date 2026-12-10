import { ChevronRightIcon, GaugeIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { IntegrationNotice } from "@/components/app/integration-notice";
import { PageContainer, PageHeader, SectionTitle } from "@/components/app/page-header";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { StatusBadge } from "@/components/app/status-badge";
import { LinkedinSource } from "@/components/diagnostic/linkedin-source";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { getLinkedinSource } from "@/lib/data/linkedin";
import { listCompletedSearches } from "@/lib/data/market";
import { db } from "@/lib/db";
import { profileDiagnostics, resumes } from "@/lib/db/schema";
import { integrations } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import { effectiveStatus } from "@/lib/runs";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Diagnóstico do LinkedIn" };
export const maxDuration = 300;

const SOURCE_LABEL: Record<string, string> = { export: "Dados do LinkedIn", pdf: "PDF do LinkedIn", paste: "Página copiada", resume: "Currículo", manual: "Preenchimento manual" };

async function Content() {
  const user = await requireUser();
  const [history, searches, resume, linkedin] = await Promise.all([
    db.query.profileDiagnostics.findMany({
      where: eq(profileDiagnostics.userId, user.id),
      orderBy: desc(profileDiagnostics.createdAt),
      limit: 20,
      with: undefined,
    }),
    listCompletedSearches(user.id),
    db.query.resumes.findFirst({ where: eq(resumes.userId, user.id), columns: { id: true } }),
    getLinkedinSource(user.id),
  ]);
  const snapshots = history.length
    ? await db.query.linkedinProfiles.findMany({
        where: (t, { inArray }) => inArray(t.id, history.map((h) => h.linkedinProfileId)),
        columns: { id: true, source: true },
      })
    : [];
  const sourceOf = new Map(snapshots.map((s) => [s.id, s.source]));
  const running = history.some((h) => ["queued", "running"].includes(effectiveStatus(h.status, h.startedAt, h.createdAt)));

  return (
    <>
      <AutoRefresh active={running} />
      <IntegrationNotice require={["ai"]} />
      <Card>
        <CardHeader>
          <CardTitle>Seu perfil do LinkedIn</CardTitle>
          <CardDescription>
            {linkedin.capture
              ? "A fonte principal de cada diagnóstico. Refaça quando quiser: a análise parte sempre da captura mais recente do seu perfil."
              : "Informe o link do seu perfil e capture o conteúdo uma vez. Depois, refazer o diagnóstico é um clique."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LinkedinSource
            aiReady={integrations().ai}
            hasResume={Boolean(resume)}
            url={linkedin.url}
            capture={
              linkedin.capture
                ? {
                    sourceLabel: SOURCE_LABEL[linkedin.capture.source] ?? linkedin.capture.source,
                    capturedAt: formatDateTime(linkedin.capture.createdAt),
                    chars: linkedin.capture.chars,
                    sections: linkedin.capture.sections.length,
                  }
                : null
            }
            searches={searches
              .filter((s) => s.listingsCount > 0)
              .map((s) => ({ id: s.id, label: `${s.role} · ${s.country} · ${s.listingsCount} vagas · ${formatDateTime(s.completedAt)}` }))}
          />
        </CardContent>
      </Card>

      <section className="space-y-3">
        <SectionTitle title="Histórico" description="Todos os diagnósticos ficam salvos para comparação ao longo do tempo." />
        {history.length ? (
          <ul className="divide-y rounded-xl border bg-card">
            {history.map((d) => {
              const status = effectiveStatus(d.status, d.startedAt, d.createdAt);
              return (
                <li key={d.id}>
                  <Link href={`/app/diagnostico/${d.id}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted/40">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-sm font-semibold tabular">
                      {d.score ?? "—"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{formatDateTime(d.createdAt)}</p>
                      <p className="text-xs text-muted-foreground">
                        {SOURCE_LABEL[sourceOf.get(d.linkedinProfileId) ?? ""] ?? "—"}
                        {d.jobSearchId ? " · com dados de mercado" : ""}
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
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon"><GaugeIcon /></EmptyMedia>
              <EmptyTitle>Nenhum diagnóstico ainda</EmptyTitle>
              <EmptyDescription>Execute o primeiro para descobrir os pontos fortes e as lacunas do seu perfil.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>
    </>
  );
}

export default function DiagnosticPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Inteligência"
        title="Diagnóstico do LinkedIn"
        description="Uma leitura honesta do seu perfil atual, com critérios explícitos e recomendações priorizadas."
      />
      <Suspense fallback={<PageSkeleton rows={2} />}>
        <Content />
      </Suspense>
    </PageContainer>
  );
}
