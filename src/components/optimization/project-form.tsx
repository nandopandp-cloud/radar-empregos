"use client";

import { useActionState } from "react";
import { createProject } from "@/app/app/otimizacao/actions";
import { SubmitButton } from "@/components/app/submit-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionState } from "@/lib/action-state";
import { CONTENT_LANGUAGE_LABELS, CONTENT_LANGUAGES } from "@/lib/labels";

const selectClass = "h-9 w-full rounded-md border bg-card px-3 text-sm";

export function ProjectForm({
  diagnostics,
  searches,
  defaultDiagnosticId,
  defaultSearchIds,
  defaultLanguage,
  aiReady,
}: {
  diagnostics: { id: string; label: string }[];
  searches: { id: string; label: string }[];
  defaultDiagnosticId?: string;
  defaultSearchIds: string[];
  defaultLanguage: string;
  aiReady: boolean;
}) {
  const [state, action] = useActionState(createProject, initialActionState);
  useActionFeedback(state);
  const err = (k: string) => state.fieldErrors?.[k]?.[0];

  return (
    <form action={action} className="space-y-6" noValidate>
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={!!err("diagnosticId")} className="sm:col-span-2">
          <FieldLabel htmlFor="diagnosticId">Diagnóstico de partida</FieldLabel>
          <select id="diagnosticId" name="diagnosticId" className={selectClass} defaultValue={defaultDiagnosticId ?? diagnostics[0]?.id}>
            {diagnostics.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
          <FieldDescription>O texto original e as recomendações priorizadas vêm deste diagnóstico.</FieldDescription>
          {err("diagnosticId") && <FieldError>{err("diagnosticId")}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="language">Idioma principal</FieldLabel>
          <select id="language" name="language" className={selectClass} defaultValue={defaultLanguage}>
            {CONTENT_LANGUAGES.map((l) => <option key={l} value={l}>{CONTENT_LANGUAGE_LABELS[l]}</option>)}
          </select>
          <FieldDescription>Você poderá gerar versões nos outros idiomas depois.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="name">Nome (opcional)</FieldLabel>
          <Input id="name" name="name" maxLength={120} placeholder="Ex.: Foco em Head of Product — Lisboa" />
        </Field>
      </FieldGroup>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Pesquisas de mercado para orientar as palavras-chave</legend>
        {searches.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {searches.map((s) => (
              <Label key={s.id} className="flex items-start gap-2.5 rounded-lg border bg-card p-3 font-normal">
                <Checkbox name="searchIds" value={s.id} defaultChecked={defaultSearchIds.includes(s.id)} className="mt-0.5" />
                <span className="text-sm">{s.label}</span>
              </Label>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhuma pesquisa concluída. A otimização funciona sem ela, mas sem dados reais de vagas as palavras-chave ficam
            baseadas apenas nos seus objetivos.
          </p>
        )}
        {err("searchIds") && <p className="text-xs text-destructive">{err("searchIds")}</p>}
        <p className="text-xs text-muted-foreground">Até 4 pesquisas.</p>
      </fieldset>

      {state.error && !state.fieldErrors && <p className="text-sm text-destructive">{state.error}</p>}
      <SubmitButton disabled={!aiReady || !diagnostics.length} pendingLabel="Criando…">
        Gerar perfil otimizado
      </SubmitButton>
    </form>
  );
}
