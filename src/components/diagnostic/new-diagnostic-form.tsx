"use client";

import { ClipboardPasteIcon, FileDownIcon, FileTextIcon, PencilLineIcon } from "lucide-react";
import { useActionState, useState } from "react";
import { createDiagnostic } from "@/app/app/diagnostico/actions";
import { SubmitButton } from "@/components/app/submit-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { initialActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";

type Source = "pdf" | "paste" | "resume" | "manual";

const SOURCES: { value: Source; label: string; hint: string; icon: React.ElementType }[] = [
  { value: "pdf", label: "PDF do LinkedIn", hint: "Recomendado", icon: FileDownIcon },
  { value: "paste", label: "Colar conteúdo", hint: "Copie da página", icon: ClipboardPasteIcon },
  { value: "resume", label: "Usar currículo", hint: "Último importado", icon: FileTextIcon },
  { value: "manual", label: "Preencher", hint: "Seção a seção", icon: PencilLineIcon },
];

export function NewDiagnosticForm({
  searches,
  hasResume,
  aiReady,
}: {
  searches: { id: string; label: string }[];
  hasResume: boolean;
  aiReady: boolean;
}) {
  const [source, setSource] = useState<Source>("pdf");
  const [state, action] = useActionState(createDiagnostic, initialActionState);
  useActionFeedback(state);
  const err = (k: string) => state.fieldErrors?.[k]?.[0];

  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="source" value={source} />
      <div role="radiogroup" aria-label="Origem do conteúdo" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SOURCES.map((s) => (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={source === s.value}
            disabled={s.value === "resume" && !hasResume}
            onClick={() => setSource(s.value)}
            className={cn(
              "flex flex-col items-start gap-1 rounded-lg border bg-card p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              source === s.value ? "border-brand ring-2 ring-brand/15" : "hover:bg-muted/50",
            )}
          >
            <s.icon className="size-4 text-muted-foreground" />
            <span className="text-sm font-medium">{s.label}</span>
            <span className="text-xs text-muted-foreground">{s.value === "resume" && !hasResume ? "Nenhum currículo" : s.hint}</span>
          </button>
        ))}
      </div>

      <FieldGroup>
        {source === "pdf" && (
          <Field data-invalid={!!err("file")}>
            <FieldLabel htmlFor="file">PDF exportado do LinkedIn</FieldLabel>
            <Input id="file" name="file" type="file" accept=".pdf,application/pdf" />
            <FieldDescription>
              No LinkedIn, abra seu perfil → <strong>Recursos</strong> (ou <strong>Mais</strong>) → <strong>Salvar como PDF</strong>. É a forma
              oficial e completa de exportar o conteúdo do perfil.
            </FieldDescription>
            {err("file") && <FieldError>{err("file")}</FieldError>}
          </Field>
        )}
        {source === "paste" && (
          <Field data-invalid={!!err("content")}>
            <FieldLabel htmlFor="content">Conteúdo do perfil</FieldLabel>
            <Textarea id="content" name="content" rows={10} placeholder="Selecione todo o conteúdo da página do seu perfil (Ctrl/Cmd + A), copie e cole aqui." />
            {err("content") && <FieldError>{err("content")}</FieldError>}
          </Field>
        )}
        {source === "resume" && (
          <p className="rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
            O texto do seu último currículo será tratado como aproximação do perfil. Seções exclusivas do LinkedIn (Em destaque,
            recomendações) aparecerão como ausentes.
          </p>
        )}
        {source === "manual" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={!!err("headline")} className="sm:col-span-2">
              <FieldLabel htmlFor="headline">Headline</FieldLabel>
              <Input id="headline" name="headline" maxLength={300} />
              {err("headline") && <FieldError>{err("headline")}</FieldError>}
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="about">Sobre</FieldLabel>
              <Textarea id="about" name="about" rows={5} />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="experiences">Experiências (cargo, empresa, período e descrição)</FieldLabel>
              <Textarea id="experiences" name="experiences" rows={6} />
            </Field>
            <Field>
              <FieldLabel htmlFor="skills">Competências</FieldLabel>
              <Textarea id="skills" name="skills" rows={2} />
            </Field>
            <Field>
              <FieldLabel htmlFor="featured">Em destaque</FieldLabel>
              <Textarea id="featured" name="featured" rows={2} />
            </Field>
            <Field>
              <FieldLabel htmlFor="education">Formação</FieldLabel>
              <Input id="education" name="education" />
            </Field>
            <Field>
              <FieldLabel htmlFor="certifications">Certificações</FieldLabel>
              <Input id="certifications" name="certifications" />
            </Field>
            <Field>
              <FieldLabel htmlFor="languages">Idiomas</FieldLabel>
              <Input id="languages" name="languages" />
            </Field>
            <Field>
              <FieldLabel htmlFor="recommendations">Recomendações recebidas</FieldLabel>
              <Input id="recommendations" name="recommendations" inputMode="numeric" placeholder="Quantidade" />
            </Field>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!err("url")}>
            <FieldLabel htmlFor="url">URL pública do perfil (opcional)</FieldLabel>
            <Input id="url" name="url" type="url" placeholder="https://www.linkedin.com/in/seu-perfil" />
            <FieldDescription>Guardada como referência. Não acessamos o LinkedIn automaticamente, respeitando seus termos de uso.</FieldDescription>
            {err("url") && <FieldError>{err("url")}</FieldError>}
          </Field>
          <Field>
            <FieldLabel htmlFor="jobSearchId">Comparar com pesquisa de mercado</FieldLabel>
            <select id="jobSearchId" name="jobSearchId" className="h-9 rounded-md border bg-card px-3 text-sm" defaultValue={searches[0]?.id ?? ""}>
              <option value="">Sem pesquisa vinculada</option>
              {searches.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
            <FieldDescription>Com uma pesquisa, o diagnóstico mede as palavras-chave do mercado no seu perfil.</FieldDescription>
          </Field>
        </div>
      </FieldGroup>
      {state.error && !state.fieldErrors && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <SubmitButton size="lg" disabled={!aiReady} pendingLabel="Enviando…">Executar diagnóstico</SubmitButton>
    </form>
  );
}
