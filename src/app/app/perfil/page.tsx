import type { Metadata } from "next";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { IntegrationNotice } from "@/components/app/integration-notice";
import { PageContainer, PageHeader } from "@/components/app/page-header";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { Meter } from "@/components/app/score";
import { EducationSection, SkillsSection } from "@/components/profile/education-skills";
import { ExperienceSection } from "@/components/profile/experience-section";
import { FactsList, InterviewPanel } from "@/components/profile/interview-panel";
import { ObjectivesForm } from "@/components/profile/objectives-form";
import { PersonalForm } from "@/components/profile/personal-form";
import { ResumeList, ResumeUpload } from "@/components/profile/resume-section";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getProfileView } from "@/lib/data/profile-view";
import { integrations } from "@/lib/env";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Meu perfil profissional" };
export const maxDuration = 120;

const TABS = ["dados", "objetivos", "curriculo", "experiencias", "formacao", "entrevista"];
type SearchParams = Promise<{ tab?: string | string[] }>;

async function ProfileContent({ searchParams }: { searchParams: SearchParams }) {
  const [{ tab }, user] = await Promise.all([searchParams, requireUser()]);
  const initialTab = typeof tab === "string" && TABS.includes(tab) ? tab : "dados";
  const v = await getProfileView(user.id);
  const parsing = v.resumes.some((r) => r.parseStatus === "queued" || r.parseStatus === "running");
  const steps = [
    ["Dados pessoais", v.progress.personal],
    ["Objetivos", v.progress.objectives],
    ["Experiências", v.progress.experiences],
    ["Competências (5+)", v.progress.skills],
    ["Entrevista", v.progress.interview],
  ] as const;

  return (
    <>
      <AutoRefresh active={parsing} />
      <Card className="gap-4 py-5">
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">Perfil profissional {v.progress.percent}% completo</span>
            </div>
            <Meter value={v.progress.percent} />
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {steps.map(([label, ok]) => (
              <li key={label} className="flex items-center gap-1.5">
                <span className={ok ? "size-1.5 rounded-full bg-success" : "size-1.5 rounded-full bg-border"} />
                {label}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Tabs defaultValue={initialTab} className="gap-6">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="dados">Dados pessoais</TabsTrigger>
          <TabsTrigger value="objetivos">Objetivos</TabsTrigger>
          <TabsTrigger value="curriculo">Currículo</TabsTrigger>
          <TabsTrigger value="experiencias">Experiências</TabsTrigger>
          <TabsTrigger value="formacao">Formação e competências</TabsTrigger>
          <TabsTrigger value="entrevista">Entrevista</TabsTrigger>
        </TabsList>

        <TabsContent value="dados">
          <Card>
            <CardHeader>
              <CardTitle>Dados pessoais</CardTitle>
              <CardDescription>Informações básicas usadas em todas as análises.</CardDescription>
            </CardHeader>
            <CardContent>
              <PersonalForm values={v.personal} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="objetivos">
          <Card>
            <CardHeader>
              <CardTitle>Objetivos profissionais</CardTitle>
              <CardDescription>Os cargos, mercados e condições que você quer conquistar. Toda otimização é feita para eles.</CardDescription>
            </CardHeader>
            <CardContent>
              <ObjectivesForm values={v.objectives} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="curriculo" className="space-y-4">
          <IntegrationNotice require={["ai", "storage"]} />
          <Card>
            <CardHeader>
              <CardTitle>Importar currículo</CardTitle>
              <CardDescription>
                Extraímos experiências, formação, competências e idiomas. Você revisa antes de importar.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <ResumeUpload />
              <ResumeList items={v.resumes} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="experiencias">
          <ExperienceSection items={v.experiences} />
        </TabsContent>

        <TabsContent value="formacao">
          <Card>
            <CardContent className="space-y-8 pt-6">
              <SkillsSection items={v.skills} />
              <EducationSection items={v.education} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="entrevista" className="space-y-6">
          <IntegrationNotice require={["ai"]} />
          <InterviewPanel interview={v.interview} aiReady={integrations().ai} />
          <FactsList facts={v.facts} experiences={v.experiences.map((e) => ({ id: e.id, label: `${e.title} — ${e.company}` }))} />
        </TabsContent>
      </Tabs>
    </>
  );
}

export default function ProfilePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Principal"
        title="Meu perfil profissional"
        description="A base de tudo: sua trajetória real, seus objetivos e as evidências que sustentam o seu posicionamento."
      />
      <Suspense fallback={<PageSkeleton />}>
        <ProfileContent searchParams={searchParams} />
      </Suspense>
    </PageContainer>
  );
}
