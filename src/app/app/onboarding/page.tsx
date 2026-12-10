import type { Metadata } from "next";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { PageContainer, PageHeader } from "@/components/app/page-header";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { OnboardingWizard } from "@/components/profile/onboarding-wizard";
import { getProfileView } from "@/lib/data/profile-view";
import { integrations } from "@/lib/env";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Configurar perfil" };
export const maxDuration = 120;

async function Content() {
  const user = await requireUser();
  const view = await getProfileView(user.id);
  const parsing = view.resumes.some((r) => r.parseStatus === "queued" || r.parseStatus === "running");
  return (
    <>
      <AutoRefresh active={parsing} />
      <OnboardingWizard view={view} aiReady={integrations().ai} />
    </>
  );
}

export default function OnboardingPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Primeiros passos"
        title="Vamos conhecer sua trajetória"
        description="Antes de qualquer análise, o sistema precisa saber quem você é e onde quer chegar. Você pode editar tudo depois em Meu perfil profissional."
      />
      <Suspense fallback={<PageSkeleton rows={1} />}>
        <Content />
      </Suspense>
    </PageContainer>
  );
}
