"use client";

import { BriefcaseBusinessIcon, PencilIcon, PlusIcon, UsersIcon } from "lucide-react";
import { useActionState, useState } from "react";
import { deleteExperience, saveExperience } from "@/app/app/perfil/actions";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { SubmitButton } from "@/components/app/submit-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { initialActionState } from "@/lib/action-state";
import { formatPeriod } from "@/lib/format";

export type ExperienceItem = {
  id: string;
  company: string;
  title: string;
  location: string | null;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  companyContext: string | null;
  responsibilities: string | null;
  deliveries: string | null;
  results: string | null;
  technologies: string[];
  competencies: string[];
  peopleLed: number | null;
  source: string;
  factsCount: number;
};

const month = (d: string | null) => (d ? d.slice(0, 7) : "");

function ExperienceDialog({ item, trigger }: { item?: ExperienceItem; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(item?.isCurrent ?? false);
  const [state, action] = useActionState(saveExperience, initialActionState);
  useActionFeedback(state, () => setOpen(false));
  const err = (k: string) => state.fieldErrors?.[k]?.[0];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? "Editar experiência" : "Nova experiência"}</DialogTitle>
          <DialogDescription>Quanto mais concreto, melhor: escopo, números e resultados reais.</DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-5" noValidate>
          {item && <input type="hidden" name="id" value={item.id} />}
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={!!err("company")}>
              <FieldLabel htmlFor="company">Empresa</FieldLabel>
              <Input id="company" name="company" defaultValue={item?.company} />
              {err("company") && <FieldError>{err("company")}</FieldError>}
            </Field>
            <Field data-invalid={!!err("title")}>
              <FieldLabel htmlFor="title">Cargo</FieldLabel>
              <Input id="title" name="title" defaultValue={item?.title} />
              {err("title") && <FieldError>{err("title")}</FieldError>}
            </Field>
            <Field data-invalid={!!err("startDate")}>
              <FieldLabel htmlFor="startDate">Início</FieldLabel>
              <Input id="startDate" name="startDate" type="month" defaultValue={month(item?.startDate ?? null)} />
              {err("startDate") && <FieldError>{err("startDate")}</FieldError>}
            </Field>
            <Field data-invalid={!!err("endDate")}>
              <FieldLabel htmlFor="endDate">Término</FieldLabel>
              <Input id="endDate" name="endDate" type="month" disabled={current} defaultValue={month(item?.endDate ?? null)} />
              {err("endDate") && <FieldError>{err("endDate")}</FieldError>}
              <Label className="mt-1 flex items-center gap-2 text-xs font-normal">
                <Checkbox name="isCurrent" checked={current} onCheckedChange={(v) => setCurrent(v === true)} />
                Trabalho atual
              </Label>
            </Field>
            <Field>
              <FieldLabel htmlFor="location">Localidade</FieldLabel>
              <Input id="location" name="location" defaultValue={item?.location ?? ""} />
            </Field>
            <Field data-invalid={!!err("peopleLed")}>
              <FieldLabel htmlFor="peopleLed">Pessoas lideradas</FieldLabel>
              <Input id="peopleLed" name="peopleLed" inputMode="numeric" defaultValue={item?.peopleLed ?? ""} placeholder="Opcional" />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="companyContext">Contexto da empresa</FieldLabel>
              <Textarea id="companyContext" name="companyContext" rows={2} defaultValue={item?.companyContext ?? ""} placeholder="Setor, porte, produto, mercado…" />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="responsibilities">Responsabilidades</FieldLabel>
              <Textarea id="responsibilities" name="responsibilities" rows={3} defaultValue={item?.responsibilities ?? ""} />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="deliveries">Principais entregas</FieldLabel>
              <Textarea id="deliveries" name="deliveries" rows={3} defaultValue={item?.deliveries ?? ""} />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="results">Resultados alcançados</FieldLabel>
              <Textarea id="results" name="results" rows={3} defaultValue={item?.results ?? ""} placeholder="Use números apenas se forem reais." />
            </Field>
            <Field>
              <FieldLabel htmlFor="technologies">Tecnologias e ferramentas</FieldLabel>
              <Input id="technologies" name="technologies" defaultValue={item?.technologies.join(", ")} />
              <FieldDescription>Separe por vírgula.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="competencies">Competências desenvolvidas</FieldLabel>
              <Input id="competencies" name="competencies" defaultValue={item?.competencies.join(", ")} />
              <FieldDescription>Separe por vírgula.</FieldDescription>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <SubmitButton pendingLabel="Salvando…">Salvar</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ExperienceSection({ items }: { items: ExperienceItem[] }) {
  if (!items.length) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BriefcaseBusinessIcon />
          </EmptyMedia>
          <EmptyTitle>Nenhuma experiência cadastrada</EmptyTitle>
          <EmptyDescription>Importe seu currículo ou adicione manualmente suas experiências.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <ExperienceDialog trigger={<Button><PlusIcon /> Adicionar experiência</Button>} />
        </EmptyContent>
      </Empty>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <ExperienceDialog trigger={<Button variant="outline" size="sm"><PlusIcon /> Adicionar experiência</Button>} />
      </div>
      <ul className="divide-y rounded-lg border bg-card">
        {items.map((e) => {
          const missing = [!e.results && "resultados", !e.responsibilities && "responsabilidades"].filter(Boolean);
          return (
            <li key={e.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1">
                <p className="font-medium">{e.title}</p>
                <p className="text-sm text-muted-foreground">
                  {e.company} · {formatPeriod(e.startDate?.slice(0, 7) ?? null, e.endDate?.slice(0, 7) ?? null, e.isCurrent)}
                  {e.location ? ` · ${e.location}` : ""}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {e.peopleLed ? (
                    <Badge variant="secondary" className="font-normal"><UsersIcon /> {e.peopleLed} pessoas</Badge>
                  ) : null}
                  {e.factsCount > 0 && <Badge variant="secondary" className="font-normal">{e.factsCount} fatos da entrevista</Badge>}
                  {e.source === "resume" && <Badge variant="outline" className="font-normal text-muted-foreground">importado do currículo</Badge>}
                  {missing.length > 0 && (
                    <Badge variant="outline" className="border-warning/50 font-normal text-[oklch(0.5_0.12_70)]">
                      sem {missing.join(" e ")}
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <ExperienceDialog item={e} trigger={<Button variant="ghost" size="icon-sm" aria-label="Editar"><PencilIcon /></Button>} />
                <ConfirmDelete title="Remover experiência?" description={`${e.title} — ${e.company}`} onConfirm={() => deleteExperience(e.id)} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
