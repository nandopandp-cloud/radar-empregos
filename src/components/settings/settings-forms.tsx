"use client";

import { useActionState, useRef } from "react";
import { changePassword, deleteAccount, savePreferences, updateAccountName } from "@/app/app/configuracoes/actions";
import { SubmitButton } from "@/components/app/submit-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { initialActionState } from "@/lib/action-state";
import { CONTENT_LANGUAGE_LABELS, CONTENT_LANGUAGES, WRITING_TONE_KEYS, WRITING_TONES } from "@/lib/labels";

const selectClass = "h-9 w-full rounded-md border bg-card px-3 text-sm";

export function NameForm({ name, email }: { name: string; email: string }) {
  const [state, action] = useActionState(updateAccountName, initialActionState);
  useActionFeedback(state);
  const err = state.fieldErrors?.name?.[0];
  return (
    <form action={action} className="space-y-4" noValidate>
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={!!err}>
          <FieldLabel htmlFor="name">Nome</FieldLabel>
          <Input id="name" name="name" defaultValue={name} autoComplete="name" />
          {err && <FieldError>{err}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="email">E-mail</FieldLabel>
          <Input id="email" value={email} readOnly disabled />
          <FieldDescription>Usado para entrar. Não é compartilhado.</FieldDescription>
        </Field>
      </FieldGroup>
      <SubmitButton size="sm" pendingLabel="Salvando…">Salvar</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState(changePassword, initialActionState);
  useActionFeedback(state, () => ref.current?.reset());
  const err = (k: string) => state.fieldErrors?.[k]?.[0];
  return (
    <form ref={ref} action={action} className="space-y-4" noValidate>
      <FieldGroup className="grid gap-4 sm:grid-cols-3">
        <Field data-invalid={!!err("currentPassword")}>
          <FieldLabel htmlFor="currentPassword">Senha atual</FieldLabel>
          <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" />
          {err("currentPassword") && <FieldError>{err("currentPassword")}</FieldError>}
        </Field>
        <Field data-invalid={!!err("newPassword")}>
          <FieldLabel htmlFor="newPassword">Nova senha</FieldLabel>
          <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={8} />
          {err("newPassword") && <FieldError>{err("newPassword")}</FieldError>}
        </Field>
        <Field data-invalid={!!err("confirm")}>
          <FieldLabel htmlFor="confirm">Confirmar nova senha</FieldLabel>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" />
          {err("confirm") && <FieldError>{err("confirm")}</FieldError>}
        </Field>
      </FieldGroup>
      <SubmitButton size="sm" pendingLabel="Alterando…">Alterar senha</SubmitButton>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteAccount, initialActionState);
  useActionFeedback(state);
  const err = (k: string) => state.fieldErrors?.[k]?.[0];
  return (
    <form action={action} className="space-y-4" noValidate>
      <p className="text-sm text-muted-foreground">
        Remove definitivamente sua conta, perfil profissional, diagnósticos, pesquisas, otimizações e documentos enviados.
        Esta ação não pode ser desfeita.
      </p>
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={!!err("password")}>
          <FieldLabel htmlFor="delete-password">Senha</FieldLabel>
          <Input id="delete-password" name="password" type="password" autoComplete="current-password" />
          {err("password") && <FieldError>{err("password")}</FieldError>}
        </Field>
        <Field data-invalid={!!err("confirmText")}>
          <FieldLabel htmlFor="confirmText">Digite EXCLUIR para confirmar</FieldLabel>
          <Input id="confirmText" name="confirmText" autoComplete="off" />
          {err("confirmText") && <FieldError>{err("confirmText")}</FieldError>}
        </Field>
      </FieldGroup>
      <SubmitButton size="sm" variant="destructive" pendingLabel="Excluindo…">Excluir minha conta</SubmitButton>
    </form>
  );
}

export function PreferencesForm({ language, tone }: { language: string; tone: string }) {
  const [state, action] = useActionState(savePreferences, initialActionState);
  useActionFeedback(state);
  return (
    <form action={action} className="space-y-6" noValidate>
      <Field className="max-w-xs">
        <FieldLabel htmlFor="defaultContentLanguage">Idioma padrão dos textos</FieldLabel>
        <select id="defaultContentLanguage" name="defaultContentLanguage" defaultValue={language} className={selectClass}>
          {CONTENT_LANGUAGES.map((l) => <option key={l} value={l}>{CONTENT_LANGUAGE_LABELS[l]}</option>)}
        </select>
        <FieldDescription>Pré-selecionado ao criar uma otimização.</FieldDescription>
      </Field>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Tom de escrita</legend>
        <RadioGroup name="writingTone" defaultValue={WRITING_TONE_KEYS.includes(tone as never) ? tone : "professional"} className="grid gap-2 sm:grid-cols-2">
          {WRITING_TONE_KEYS.map((k) => (
            <Label key={k} htmlFor={`tone-${k}`} className="flex items-start gap-3 rounded-lg border bg-card p-3 font-normal has-data-[state=checked]:border-brand has-data-[state=checked]:bg-brand-soft/40">
              <RadioGroupItem id={`tone-${k}`} value={k} className="mt-0.5" />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">{WRITING_TONES[k].label}</span>
                <span className="block text-xs text-muted-foreground">{WRITING_TONES[k].description}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        <p className="text-xs text-muted-foreground">Vale para as próximas gerações e regenerações. O tom nunca altera os fatos.</p>
      </fieldset>
      <SubmitButton size="sm" pendingLabel="Salvando…">Salvar preferências</SubmitButton>
    </form>
  );
}
