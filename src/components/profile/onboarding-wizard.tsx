"use client";

import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { completeOnboarding } from "@/app/app/perfil/actions";
import { runAction } from "@/components/app/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import type { ProfileView } from "@/lib/data/profile-view";
import { cn } from "@/lib/utils";
import { ExperienceSection } from "./experience-section";
import { FactsList, InterviewPanel } from "./interview-panel";
import { ObjectivesForm } from "./objectives-form";
import { PersonalForm } from "./personal-form";
import { ResumeList, ResumeUpload } from "./resume-section";

const STEPS = [
  { key: "dados", title: "Dados pessoais", description: "Quem é você e onde está." },
  { key: "objetivos", title: "Objetivos", description: "Cargos, países e condições que você busca." },
  { key: "experiencia", title: "Experiência", description: "Importe o currículo ou cadastre manualmente." },
  { key: "entrevista", title: "Entrevista", description: "Opcional, mas é o que mais melhora o resultado." },
] as const;

export function OnboardingWizard({ view, aiReady }: { view: ProfileView; aiReady: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(() => {
    if (!view.progress.personal) return 0;
    if (!view.progress.objectives) return 1;
    if (!view.progress.experiences) return 2;
    return 3;
  });
  const [finishing, start] = useTransition();
  const next = () => setStep((s) => Math.min(STEPS.length - 1, s + 1));
  const finish = () =>
    start(async () => {
      const res = await runAction(completeOnboarding);
      if (res.ok) router.push("/app");
    });
  const current = STEPS[step];

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <ol className="flex gap-2 overflow-x-auto lg:flex-col lg:gap-1">
        {STEPS.map((s, i) => (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => setStep(i)}
              className={cn(
                "flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm whitespace-nowrap transition-colors",
                i === step ? "bg-card font-medium shadow-xs ring-1 ring-border" : "text-muted-foreground hover:bg-muted",
              )}
            >
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full border text-[10px] tabular",
                  i < step && "border-success bg-success text-white",
                  i === step && "border-foreground",
                )}
              >
                {i < step ? <CheckIcon className="size-3" /> : i + 1}
              </span>
              {s.title}
            </button>
          </li>
        ))}
      </ol>

      <Card>
        <CardHeader>
          <CardTitle>{current.title}</CardTitle>
          <CardDescription>{current.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {step === 0 && <PersonalForm values={view.personal} onSaved={next} />}
          {step === 1 && <ObjectivesForm values={view.objectives} onSaved={next} />}
          {step === 2 && (
            <div className="space-y-6">
              <ResumeUpload />
              <ResumeList items={view.resumes} />
              <ExperienceSection items={view.experiences} />
            </div>
          )}
          {step === 3 && (
            <div className="space-y-6">
              <InterviewPanel interview={view.interview} aiReady={aiReady} />
              {view.facts.length > 0 && (
                <FactsList facts={view.facts} experiences={view.experiences.map((e) => ({ id: e.id, label: `${e.title} — ${e.company}` }))} />
              )}
            </div>
          )}
          <div className="flex items-center justify-between border-t pt-5">
            <Button variant="ghost" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
              <ArrowLeftIcon /> Voltar
            </Button>
            {step < STEPS.length - 1 ? (
              step >= 2 ? (
                <Button variant="outline" onClick={next}>
                  Continuar <ArrowRightIcon />
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">Salve para continuar</span>
              )
            ) : (
              <Button onClick={finish} disabled={finishing || !view.progress.personal || !view.progress.objectives}>
                {finishing && <Spinner />} Concluir e ir para a visão geral
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
