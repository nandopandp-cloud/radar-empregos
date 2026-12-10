"use client";

import { useActionState, useState } from "react";
import { createComparison, createSearch } from "@/app/app/mercado/actions";
import { SubmitButton } from "@/components/app/submit-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { initialActionState } from "@/lib/action-state";
import { OTHER_COUNTRIES, PRIORITY_COUNTRIES, SENIORITIES, SENIORITY_LABELS, WORK_MODELS, WORK_MODEL_LABELS } from "@/lib/labels";

const selectClass = "h-9 w-full rounded-md border bg-card px-3 text-sm";

export function SearchForm({
  defaults,
  aiReady,
}: {
  defaults: { role: string; country: string; seniority: string | null; roles: string[] };
  aiReady: boolean;
}) {
  const [state, action] = useActionState(createSearch, initialActionState);
  useActionFeedback(state);
  const known = [...PRIORITY_COUNTRIES, ...OTHER_COUNTRIES] as string[];
  const [country, setCountry] = useState(known.includes(defaults.country) ? defaults.country : defaults.country ? "__other" : "Portugal");
  const err = (k: string) => state.fieldErrors?.[k]?.[0];

  return (
    <form action={action} className="space-y-6" noValidate>
      <FieldGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field data-invalid={!!err("role")} className="lg:col-span-2">
          <FieldLabel htmlFor="role">Cargo</FieldLabel>
          <Input id="role" name="role" defaultValue={defaults.role} list="role-options" placeholder="Ex.: Head of Product" />
          <datalist id="role-options">{defaults.roles.map((r) => <option key={r} value={r} />)}</datalist>
          {err("role") && <FieldError>{err("role")}</FieldError>}
        </Field>
        <Field data-invalid={!!err("country")}>
          <FieldLabel htmlFor="country">País</FieldLabel>
          <select id="country" name="country" className={selectClass} value={country} onChange={(e) => setCountry(e.target.value)}>
            <optgroup label="Prioritários">
              {PRIORITY_COUNTRIES.map((c) => <option key={c}>{c}</option>)}
            </optgroup>
            <optgroup label="Outros países">
              {OTHER_COUNTRIES.map((c) => <option key={c}>{c}</option>)}
            </optgroup>
            <option value="__other">Outro…</option>
          </select>
          {country === "__other" && (
            <Input name="otherCountry" defaultValue={known.includes(defaults.country) ? "" : defaults.country} placeholder="Nome do país" className="mt-2" />
          )}
          {err("country") && <FieldError>{err("country")}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="city">Cidade (opcional)</FieldLabel>
          <Input id="city" name="city" placeholder="Ex.: Lisboa" />
        </Field>
        <Field>
          <FieldLabel htmlFor="seniority">Senioridade</FieldLabel>
          <select id="seniority" name="seniority" className={selectClass} defaultValue={defaults.seniority ?? ""}>
            <option value="">Qualquer</option>
            {SENIORITIES.map((s) => <option key={s} value={s}>{SENIORITY_LABELS[s]}</option>)}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="workModel">Modelo de trabalho</FieldLabel>
          <select id="workModel" name="workModel" className={selectClass} defaultValue="">
            <option value="">Qualquer</option>
            {WORK_MODELS.map((w) => <option key={w} value={w}>{WORK_MODEL_LABELS[w]}</option>)}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="jobLanguage">Idioma da vaga</FieldLabel>
          <select id="jobLanguage" name="jobLanguage" className={selectClass} defaultValue="">
            <option value="">Qualquer</option>
            <option>Português</option>
            <option>Inglês</option>
            <option>Espanhol</option>
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="sector">Setor (opcional)</FieldLabel>
          <Input id="sector" name="sector" placeholder="Ex.: Fintech" />
        </Field>
        <Field data-invalid={!!err("targetCount")}>
          <FieldLabel htmlFor="targetCount">Vagas a analisar</FieldLabel>
          <Input id="targetCount" name="targetCount" type="number" min={5} max={15} defaultValue={10} />
          <FieldDescription>Entre 5 e 15. Mais vagas = análise mais robusta e mais demorada.</FieldDescription>
          {err("targetCount") && <FieldError>{err("targetCount")}</FieldError>}
        </Field>
      </FieldGroup>
      <Label className="flex items-center gap-3 font-normal">
        <Switch name="remoteInternational" />
        Incluir oportunidades remotas internacionais abertas a quem mora nesse país
      </Label>
      {state.error && !state.fieldErrors && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <SubmitButton size="lg" disabled={!aiReady} pendingLabel="Iniciando…">Pesquisar vagas reais</SubmitButton>
    </form>
  );
}

export function ComparisonForm({ searches }: { searches: { id: string; label: string }[] }) {
  const [state, action] = useActionState(createComparison, initialActionState);
  useActionFeedback(state);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">
        {searches.map((s) => (
          <Label key={s.id} className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 font-normal">
            <Checkbox name="searchIds" value={s.id} />
            <span className="text-sm">{s.label}</span>
          </Label>
        ))}
      </div>
      <SubmitButton variant="outline" pendingLabel="Iniciando…">Comparar mercados</SubmitButton>
    </form>
  );
}
