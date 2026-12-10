"use client";

import { useActionState } from "react";
import { savePersonal } from "@/app/app/perfil/actions";
import { SubmitButton } from "@/components/app/submit-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { initialActionState } from "@/lib/action-state";

export type PersonalValues = {
  fullName: string;
  country: string;
  city: string;
  currentTitle: string;
  summary: string;
};

export function PersonalForm({ values, onSaved }: { values: PersonalValues; onSaved?: () => void }) {
  const [state, action] = useActionState(savePersonal, initialActionState);
  useActionFeedback(state, onSaved);
  const err = (k: string) => state.fieldErrors?.[k]?.[0];
  return (
    <form action={action} className="space-y-6" noValidate>
      <FieldGroup className="grid gap-5 sm:grid-cols-2">
        <Field data-invalid={!!err("fullName")} className="sm:col-span-2">
          <FieldLabel htmlFor="fullName">Nome completo</FieldLabel>
          <Input id="fullName" name="fullName" defaultValue={values.fullName} autoComplete="name" />
          {err("fullName") && <FieldError>{err("fullName")}</FieldError>}
        </Field>
        <Field data-invalid={!!err("country")}>
          <FieldLabel htmlFor="country">País de residência</FieldLabel>
          <Input id="country" name="country" defaultValue={values.country} placeholder="Ex.: Brasil" autoComplete="country-name" />
          {err("country") && <FieldError>{err("country")}</FieldError>}
        </Field>
        <Field data-invalid={!!err("city")}>
          <FieldLabel htmlFor="city">Cidade</FieldLabel>
          <Input id="city" name="city" defaultValue={values.city} placeholder="Ex.: São Paulo" />
          {err("city") && <FieldError>{err("city")}</FieldError>}
        </Field>
        <Field data-invalid={!!err("currentTitle")} className="sm:col-span-2">
          <FieldLabel htmlFor="currentTitle">Cargo atual</FieldLabel>
          <Input id="currentTitle" name="currentTitle" defaultValue={values.currentTitle} placeholder="Ex.: Senior Product Manager" />
          {err("currentTitle") && <FieldError>{err("currentTitle")}</FieldError>}
        </Field>
        <Field data-invalid={!!err("summary")} className="sm:col-span-2">
          <FieldLabel htmlFor="summary">Resumo profissional (opcional)</FieldLabel>
          <Textarea id="summary" name="summary" rows={4} defaultValue={values.summary} />
          <FieldDescription>Como você descreveria sua trajetória em poucas linhas, com suas palavras.</FieldDescription>
          {err("summary") && <FieldError>{err("summary")}</FieldError>}
        </Field>
      </FieldGroup>
      <SubmitButton pendingLabel="Salvando…">Salvar dados pessoais</SubmitButton>
    </form>
  );
}
