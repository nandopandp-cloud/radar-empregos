import type { Metadata } from "next";
import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { PageContainer, PageHeader } from "@/components/app/page-header";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { Meter } from "@/components/app/score";
import { PreferencesForm } from "@/components/settings/settings-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { monthlySpendUsd } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { professionalProfiles } from "@/lib/db/schema";
import { env, integrations } from "@/lib/env";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Preferências" };

const usd = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" });

async function Content() {
  const user = await requireUser();
  const [profile, spent] = await Promise.all([
    db.query.professionalProfiles.findFirst({
      where: eq(professionalProfiles.userId, user.id),
      columns: { defaultContentLanguage: true, writingTone: true },
    }),
    monthlySpendUsd(user.id),
  ]);
  const limit = env.aiMonthlyBudgetUsd;
  const status = integrations();
  const items = [
    { label: "Anthropic API (análises e textos)", ok: status.ai },
    { label: "Vercel Blob (arquivos originais)", ok: status.storage },
    { label: "Banco de dados", ok: status.database },
  ];

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Escrita</CardTitle>
          <CardDescription>Como a IA deve redigir as versões otimizadas do seu perfil.</CardDescription>
        </CardHeader>
        <CardContent>
          <PreferencesForm language={profile?.defaultContentLanguage ?? "pt"} tone={profile?.writingTone ?? "professional"} />
        </CardContent>
      </Card>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Uso de IA neste mês</CardTitle>
            <CardDescription>Custo estimado a partir dos tokens registrados em cada chamada.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-2xl font-semibold tabular">{usd.format(spent)}</p>
            {limit ? (
              <>
                <Meter value={(spent / limit) * 100} />
                <p className="text-xs text-muted-foreground">Limite mensal: {usd.format(limit)}. Ao atingi-lo, novas análises ficam bloqueadas até o próximo mês.</p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Sem limite mensal configurado.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Integrações</CardTitle>
            <CardDescription>Configuradas pelo administrador da plataforma.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {items.map((i) => (
                <li key={i.label} className="flex items-center justify-between gap-3 text-sm">
                  <span>{i.label}</span>
                  <Badge variant="secondary" className={i.ok ? "border-0 bg-success-soft text-success" : "border-0 bg-warning-soft text-[oklch(0.5_0.12_70)]"}>
                    {i.ok ? "Ativa" : "Pendente"}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export default function PreferencesPage() {
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader eyebrow="Configurações" title="Preferências" />
      <Suspense fallback={<PageSkeleton rows={1} />}>
        <Content />
      </Suspense>
    </PageContainer>
  );
}
