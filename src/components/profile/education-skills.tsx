"use client";

import { GraduationCapIcon, PlusIcon } from "lucide-react";
import { useActionState, useState } from "react";
import { addSkills, deleteEducation, deleteSkill, saveEducation } from "@/app/app/perfil/actions";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { SubmitButton } from "@/components/app/submit-button";
import { runAction, useActionFeedback } from "@/components/app/use-action-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { initialActionState } from "@/lib/action-state";
import { SKILL_CATEGORIES, SKILL_CATEGORY_LABELS, type SkillCategory } from "@/lib/labels";
import { XIcon } from "lucide-react";

export type EducationItem = {
  id: string;
  kind: string;
  institution: string;
  title: string;
  field: string | null;
  startYear: number | null;
  endYear: number | null;
};
export type SkillItem = { id: string; name: string; category: SkillCategory; source: string };

const KIND_LABEL: Record<string, string> = { degree: "Formação", certification: "Certificação", course: "Curso" };
const selectClass = "h-9 w-full rounded-md border bg-card px-3 text-sm";

function EducationDialog() {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(saveEducation, initialActionState);
  useActionFeedback(state, () => setOpen(false));
  const err = (k: string) => state.fieldErrors?.[k]?.[0];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm"><PlusIcon /> Adicionar</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Formação, certificação ou curso</DialogTitle>
        </DialogHeader>
        <form action={action} className="space-y-5" noValidate>
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="kind">Tipo</FieldLabel>
              <select id="kind" name="kind" className={selectClass} defaultValue="degree">
                <option value="degree">Formação acadêmica</option>
                <option value="certification">Certificação</option>
                <option value="course">Curso</option>
              </select>
            </Field>
            <Field data-invalid={!!err("institution")}>
              <FieldLabel htmlFor="institution">Instituição</FieldLabel>
              <Input id="institution" name="institution" />
              {err("institution") && <FieldError>{err("institution")}</FieldError>}
            </Field>
            <Field data-invalid={!!err("title")} className="sm:col-span-2">
              <FieldLabel htmlFor="title">Título</FieldLabel>
              <Input id="title" name="title" placeholder="Ex.: MBA em Gestão de Produtos" />
              {err("title") && <FieldError>{err("title")}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="field">Área</FieldLabel>
              <Input id="field" name="field" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field data-invalid={!!err("startYear")}>
                <FieldLabel htmlFor="startYear">Início</FieldLabel>
                <Input id="startYear" name="startYear" inputMode="numeric" placeholder="AAAA" />
              </Field>
              <Field data-invalid={!!err("endYear")}>
                <FieldLabel htmlFor="endYear">Conclusão</FieldLabel>
                <Input id="endYear" name="endYear" inputMode="numeric" placeholder="AAAA" />
              </Field>
            </div>
            <Field data-invalid={!!err("credentialUrl")} className="sm:col-span-2">
              <FieldLabel htmlFor="credentialUrl">Link da credencial (opcional)</FieldLabel>
              <Input id="credentialUrl" name="credentialUrl" type="url" />
              {err("credentialUrl") && <FieldError>{err("credentialUrl")}</FieldError>}
            </Field>
          </FieldGroup>
          <DialogFooter>
            <SubmitButton pendingLabel="Salvando…">Salvar</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EducationSection({ items }: { items: EducationItem[] }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Formação e certificações</h3>
        <EducationDialog />
      </div>
      {items.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {items.map((e) => (
            <li key={e.id} className="flex items-start justify-between gap-3 p-4">
              <div className="flex gap-3">
                <GraduationCapIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">{e.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {KIND_LABEL[e.kind] ?? e.kind} · {e.institution}
                    {e.field ? ` · ${e.field}` : ""}
                    {e.endYear ? ` · ${e.endYear}` : ""}
                  </p>
                </div>
              </div>
              <ConfirmDelete title="Remover item?" description={e.title} onConfirm={() => deleteEducation(e.id)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Nenhuma formação cadastrada.</p>
      )}
    </div>
  );
}

export function SkillsSection({ items }: { items: SkillItem[] }) {
  const [state, action] = useActionState(addSkills, initialActionState);
  const [formKey, setFormKey] = useState(0);
  useActionFeedback(state, () => setFormKey((k) => k + 1));
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-medium">Competências confirmadas</h3>
      <form key={formKey} action={action} className="flex flex-col gap-2 sm:flex-row" noValidate>
        <Field className="flex-1" data-invalid={!!state.fieldErrors?.names}>
          <Input name="names" placeholder="Ex.: Product Discovery, OKR, SQL" aria-label="Competências" />
          {state.fieldErrors?.names ? <FieldError>{state.fieldErrors.names[0]}</FieldError> : <FieldDescription>Separe por vírgula. Cadastre apenas competências que você realmente tem.</FieldDescription>}
        </Field>
        <select name="category" className={`${selectClass} sm:w-56`} aria-label="Categoria" defaultValue="technical">
          {SKILL_CATEGORIES.map((c) => (
            <option key={c} value={c}>{SKILL_CATEGORY_LABELS[c]}</option>
          ))}
        </select>
        <SubmitButton variant="outline" pendingLabel="Adicionando…">Adicionar</SubmitButton>
      </form>
      {items.length ? (
        <div className="space-y-3">
          {SKILL_CATEGORIES.map((cat) => {
            const list = items.filter((s) => s.category === cat);
            if (!list.length) return null;
            return (
              <div key={cat} className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">{SKILL_CATEGORY_LABELS[cat]}</p>
                <div className="flex flex-wrap gap-1.5">
                  {list.map((s) => (
                    <Badge key={s.id} variant="secondary" className="gap-1 pr-1 font-normal">
                      {s.name}
                      <button
                        type="button"
                        className="rounded-sm p-0.5 hover:bg-foreground/10"
                        aria-label={`Remover ${s.name}`}
                        onClick={() => runAction(() => deleteSkill(s.id))}
                      >
                        <XIcon className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhuma competência cadastrada.</p>
      )}
    </div>
  );
}
