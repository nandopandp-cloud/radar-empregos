"use client";

import { MessageSquareTextIcon, RotateCcwIcon, SparklesIcon } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import {
  addFact,
  answerInterview,
  deleteFact,
  finishInterview,
  restartInterview,
  startInterview,
} from "@/app/app/perfil/actions";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { SubmitButton } from "@/components/app/submit-button";
import { runAction, useActionFeedback } from "@/components/app/use-action-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { initialActionState } from "@/lib/action-state";
import { FACT_KIND_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export type InterviewData = {
  status: string;
  messages: { role: "assistant" | "user"; content: string }[];
} | null;
export type FactItem = { id: string; kind: string; statement: string; source: string; experienceLabel: string | null };

function PendingAnswer() {
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner /> Analisando sua resposta e preparando a próxima pergunta…
    </div>
  );
}

export function InterviewPanel({ interview, aiReady }: { interview: InterviewData; aiReady: boolean }) {
  const [state, action, isPending] = useActionState(answerInterview, initialActionState);
  const [k, setK] = useState(0);
  const [starting, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  useActionFeedback(state, () => setK((x) => x + 1));
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [interview?.messages.length, isPending]);

  if (!interview || !interview.messages.length) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon"><MessageSquareTextIcon /></EmptyMedia>
          <EmptyTitle>Entrevista inteligente</EmptyTitle>
          <EmptyDescription>
            Perguntas adaptativas para descobrir resultados, escopo e decisões que normalmente não aparecem no currículo.
            Leva de 10 a 15 minutos e você pode parar quando quiser.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button disabled={!aiReady || starting} onClick={() => start(async () => void (await runAction(startInterview)))}>
            {starting ? <Spinner /> : <SparklesIcon />} Começar entrevista
          </Button>
          {!aiReady && <p className="text-xs text-muted-foreground">Requer a integração com a Anthropic API.</p>}
        </EmptyContent>
      </Empty>
    );
  }

  const active = interview.status === "active";
  return (
    <div className="flex flex-col rounded-lg border bg-card">
      <div className="max-h-[480px] space-y-4 overflow-y-auto p-4 sm:p-6">
        {interview.messages.map((m, i) => (
          <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[85%] whitespace-pre-wrap rounded-xl px-4 py-2.5 text-sm leading-relaxed",
                m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted",
              )}
            >
              {m.content}
            </div>
          </div>
        ))}
        {isPending && <PendingAnswer />}
        <div ref={endRef} />
      </div>
      <div className="border-t p-4">
        {active ? (
          <form key={k} action={action} className="space-y-3" noValidate>
            <Field data-invalid={!!state.fieldErrors?.answer}>
              <Textarea
                name="answer"
                rows={3}
                placeholder="Responda com detalhes concretos. Se não souber um número, diga — não precisa estimar."
                aria-label="Sua resposta"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
                }}
              />
              {state.fieldErrors?.answer && <FieldError>{state.fieldErrors.answer[0]}</FieldError>}
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => runAction(finishInterview)}>
                Encerrar entrevista
              </Button>
              <SubmitButton pendingLabel="Enviando…">Enviar resposta</SubmitButton>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">Entrevista concluída.</p>
            <Button
              variant="outline"
              size="sm"
              disabled={!aiReady || starting}
              onClick={() => start(async () => void (await runAction(restartInterview)))}
            >
              {starting ? <Spinner /> : <RotateCcwIcon />} Nova rodada de perguntas
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function FactsList({ facts, experiences }: { facts: FactItem[]; experiences: { id: string; label: string }[] }) {
  const [state, action] = useActionState(addFact, initialActionState);
  const [k, setK] = useState(0);
  useActionFeedback(state, () => setK((x) => x + 1));
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-medium">Fatos registrados ({facts.length})</h3>
        <p className="text-xs text-muted-foreground">
          A IA de redação só pode usar estes fatos e o seu histórico. Remova qualquer item impreciso.
        </p>
      </div>
      {facts.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card">
          {facts.map((f) => (
            <li key={f.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="space-y-1">
                <p className="text-sm">{f.statement}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="secondary" className="font-normal">{FACT_KIND_LABELS[f.kind] ?? f.kind}</Badge>
                  {f.experienceLabel && <Badge variant="outline" className="font-normal text-muted-foreground">{f.experienceLabel}</Badge>}
                  <Badge variant="outline" className="font-normal text-muted-foreground">{f.source === "interview" ? "entrevista" : "manual"}</Badge>
                </div>
              </div>
              <ConfirmDelete title="Remover fato?" description={f.statement} onConfirm={() => deleteFact(f.id)} />
            </li>
          ))}
        </ul>
      )}
      <form key={k} action={action} className="grid gap-2 rounded-lg border border-dashed p-3 sm:grid-cols-[1fr_160px_200px_auto]" noValidate>
        <Field data-invalid={!!state.fieldErrors?.statement}>
          <Textarea name="statement" rows={1} placeholder="Adicionar fato manualmente (ex.: Liderei a expansão para 3 países)" aria-label="Fato" className="min-h-9" />
          {state.fieldErrors?.statement && <FieldError>{state.fieldErrors.statement[0]}</FieldError>}
        </Field>
        <select name="kind" className="h-9 rounded-md border bg-card px-2 text-sm" aria-label="Tipo" defaultValue="achievement">
          {Object.entries(FACT_KIND_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <select name="experienceId" className="h-9 rounded-md border bg-card px-2 text-sm" aria-label="Experiência" defaultValue="">
          <option value="">Sem experiência específica</option>
          {experiences.map((e) => (
            <option key={e.id} value={e.id}>{e.label}</option>
          ))}
        </select>
        <SubmitButton variant="outline" pendingLabel="…">Adicionar</SubmitButton>
      </form>
    </div>
  );
}
