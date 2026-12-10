"use client";

import { useActionState, useState } from "react";
import { deleteLanguage, saveLanguage } from "@/app/app/perfil/actions";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { SubmitButton } from "@/components/app/submit-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { initialActionState } from "@/lib/action-state";
import { PROFICIENCIES, PROFICIENCY_LABELS, type Proficiency } from "@/lib/labels";

export type LanguageItem = { id: string; language: string; proficiency: Proficiency };

export function LanguagesSection({ items }: { items: LanguageItem[] }) {
  const [state, action] = useActionState(saveLanguage, initialActionState);
  const [k, setK] = useState(0);
  useActionFeedback(state, () => setK((x) => x + 1));
  return (
    <div className="space-y-5">
      <form key={k} action={action} className="grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end" noValidate>
        <Field data-invalid={!!state.fieldErrors?.language}>
          <FieldLabel htmlFor="language">Idioma</FieldLabel>
          <Input id="language" name="language" placeholder="Ex.: Inglês" list="lang-suggestions" />
          <datalist id="lang-suggestions">
            {["Português", "Inglês", "Espanhol", "Francês", "Alemão", "Italiano"].map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
          {state.fieldErrors?.language && <FieldError>{state.fieldErrors.language[0]}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="proficiency">Proficiência</FieldLabel>
          <select id="proficiency" name="proficiency" className="h-9 rounded-md border bg-card px-3 text-sm" defaultValue="advanced">
            {PROFICIENCIES.map((p) => (
              <option key={p} value={p}>{PROFICIENCY_LABELS[p]}</option>
            ))}
          </select>
        </Field>
        <SubmitButton variant="outline" pendingLabel="Salvando…">Adicionar</SubmitButton>
      </form>
      {items.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {items.map((l) => (
            <li key={l.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-sm font-medium">{l.language}</p>
                <p className="text-xs text-muted-foreground">{PROFICIENCY_LABELS[l.proficiency]}</p>
              </div>
              <ConfirmDelete title="Remover idioma?" description={l.language} onConfirm={() => deleteLanguage(l.id)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Nenhum idioma cadastrado.</p>
      )}
    </div>
  );
}
