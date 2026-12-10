"use client";

import { useActionState } from "react";
import { saveObjectives } from "@/app/app/perfil/actions";
import { SubmitButton } from "@/components/app/submit-button";
import { TagInput } from "@/components/app/tag-input";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { initialActionState } from "@/lib/action-state";
import {
  CURRENCIES,
  OTHER_COUNTRIES,
  PRIORITY_COUNTRIES,
  SENIORITIES,
  SENIORITY_LABELS,
  WORK_MODELS,
  WORK_MODEL_LABELS,
} from "@/lib/labels";

export type ObjectivesValues = {
  targetRoles: string[];
  areas: string[];
  seniority: string | null;
  countries: string[];
  workModels: string[];
  openToRelocation: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string;
};

const selectClass =
  "h-9 w-full rounded-md border bg-card px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40";

export function ObjectivesForm({ values, onSaved }: { values: ObjectivesValues; onSaved?: () => void }) {
  const [state, action] = useActionState(saveObjectives, initialActionState);
  useActionFeedback(state, onSaved);
  const err = (k: string) => state.fieldErrors?.[k]?.[0];
  return (
    <form action={action} className="space-y-8" noValidate>
      <FieldGroup className="grid gap-5 sm:grid-cols-2">
        <Field data-invalid={!!err("targetRoles")} className="sm:col-span-2">
          <FieldLabel htmlFor="targetRoles">Cargos desejados</FieldLabel>
          <TagInput id="targetRoles" name="targetRoles" defaultValue={values.targetRoles} placeholder="Ex.: Head of Product — Enter para adicionar" invalid={!!err("targetRoles")} max={10} />
          <FieldDescription>Use os títulos como aparecem nas vagas. Você pode incluir variações.</FieldDescription>
          {err("targetRoles") && <FieldError>{err("targetRoles")}</FieldError>}
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="areas">Áreas de atuação</FieldLabel>
          <TagInput id="areas" name="areas" defaultValue={values.areas} placeholder="Ex.: Produto digital, Fintech" max={10} />
        </Field>
        <Field>
          <FieldLabel htmlFor="seniority">Senioridade desejada</FieldLabel>
          <select id="seniority" name="seniority" defaultValue={values.seniority ?? ""} className={selectClass}>
            <option value="">Selecione</option>
            {SENIORITIES.map((s) => (
              <option key={s} value={s}>
                {SENIORITY_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="countries">Países prioritários</FieldLabel>
          <TagInput id="countries" name="countries" defaultValue={values.countries} suggestions={[...PRIORITY_COUNTRIES, ...OTHER_COUNTRIES]} placeholder="Ex.: Portugal" max={12} />
        </Field>
      </FieldGroup>

      <FieldSet>
        <FieldLegend variant="label">Modelo de trabalho</FieldLegend>
        <div className="flex flex-wrap gap-4">
          {WORK_MODELS.map((w) => (
            <Label key={w} className="flex items-center gap-2 font-normal">
              <Checkbox name="workModels" value={w} defaultChecked={values.workModels.includes(w)} />
              {WORK_MODEL_LABELS[w]}
            </Label>
          ))}
        </div>
        <Label className="mt-2 flex items-center gap-3 font-normal">
          <Switch name="openToRelocation" defaultChecked={values.openToRelocation} />
          Tenho interesse em relocation
        </Label>
      </FieldSet>

      <FieldSet>
        <FieldLegend variant="label">Remuneração desejada</FieldLegend>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field data-invalid={!!err("salaryMin")}>
            <FieldLabel htmlFor="salaryMin" className="text-xs text-muted-foreground">Mínimo</FieldLabel>
            <Input id="salaryMin" name="salaryMin" inputMode="numeric" defaultValue={values.salaryMin ?? ""} />
          </Field>
          <Field data-invalid={!!err("salaryMax")}>
            <FieldLabel htmlFor="salaryMax" className="text-xs text-muted-foreground">Máximo</FieldLabel>
            <Input id="salaryMax" name="salaryMax" inputMode="numeric" defaultValue={values.salaryMax ?? ""} />
            {err("salaryMax") && <FieldError>{err("salaryMax")}</FieldError>}
          </Field>
          <Field>
            <FieldLabel htmlFor="salaryCurrency" className="text-xs text-muted-foreground">Moeda</FieldLabel>
            <select id="salaryCurrency" name="salaryCurrency" defaultValue={values.salaryCurrency ?? ""} className={selectClass}>
              <option value="">—</option>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="salaryPeriod" className="text-xs text-muted-foreground">Período</FieldLabel>
            <select id="salaryPeriod" name="salaryPeriod" defaultValue={values.salaryPeriod} className={selectClass}>
              <option value="year">Por ano</option>
              <option value="month">Por mês</option>
            </select>
          </Field>
        </div>
      </FieldSet>
      <SubmitButton pendingLabel="Salvando…">Salvar objetivos</SubmitButton>
    </form>
  );
}
