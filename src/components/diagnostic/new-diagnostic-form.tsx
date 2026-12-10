"use client";

import { ClipboardPasteIcon, DatabaseIcon, ExternalLinkIcon, FileDownIcon, FileTextIcon, PencilLineIcon } from "lucide-react";
import { useActionState, useState } from "react";
import { createDiagnostic } from "@/app/app/diagnostico/actions";
import { SubmitButton } from "@/components/app/submit-button";
import { ExportPicker } from "@/components/diagnostic/export-picker";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { initialActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";

type Source = "export" | "pdf" | "paste" | "resume" | "manual";

function normalizeProfileUrl(v: string): string | null {
  const t = v.trim();
  if (!/(^|\/\/|\.)linkedin\.com\/in\/[^/\s?#]+/i.test(t)) return null;
  return /^https?:\/\//i.test(t) ? t : `https://${t.replace(/^\/+/, "")}`;
}

const SOURCES: { value: Source; label: string; hint: string; icon: React.ElementType }[] = [
  { value: "export", label: "Dados do LinkedIn", hint: "Recomendado · mais preciso", icon: DatabaseIcon },
  { value: "pdf", label: "PDF do perfil", hint: "Na hora · “Salvar como PDF”", icon: FileDownIcon },
  { value: "paste", label: "Colar da página", hint: "Alternativa rápida", icon: ClipboardPasteIcon },
  { value: "resume", label: "Usar currículo", hint: "Último importado", icon: FileTextIcon },
  { value: "manual", label: "Preencher", hint: "Seção a seção", icon: PencilLineIcon },
];

export function NewDiagnosticForm({
  searches,
  hasResume,
  aiReady,
  defaultUrl = "",
  submitLabel = "Executar diagnóstico",
}: {
  searches: { id: string; label: string }[];
  hasResume: boolean;
  aiReady: boolean;
  defaultUrl?: string;
  submitLabel?: string;
}) {
  const [source, setSource] = useState<Source>("export");
  const [url, setUrl] = useState(defaultUrl);
  const profileHref = normalizeProfileUrl(url);
  const [state, action] = useActionState(createDiagnostic, initialActionState);
  useActionFeedback(state);
  const err = (k: string) => state.fieldErrors?.[k]?.[0];

  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="source" value={source} />
      <Field data-invalid={!!err("url")}>
        <FieldLabel htmlFor="url">1. Link do seu perfil no LinkedIn</FieldLabel>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="url"
            name="url"
            inputMode="url"
            autoComplete="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="linkedin.com/in/seu-perfil"
            className="sm:flex-1"
          />
          <Button type="button" variant="outline" asChild={Boolean(profileHref)} disabled={!profileHref}>
            {profileHref ? (
              <a href={profileHref} target="_blank" rel="noreferrer">
                <ExternalLinkIcon /> Abrir meu perfil
              </a>
            ) : (
              <span>
                <ExternalLinkIcon /> Abrir meu perfil
              </span>
            )}
          </Button>
        </div>
        <FieldDescription>
          Identifica o seu perfil. O LinkedIn não permite que outros sistemas leiam perfis pelo link, então no passo 2 você traz o conteúdo
          pelos canais oficiais do próprio LinkedIn.
        </FieldDescription>
        {err("url") && <FieldError>{err("url")}</FieldError>}
      </Field>

      <p className="text-sm font-medium">2. Conteúdo do perfil</p>
      <div role="radiogroup" aria-label="Origem do conteúdo" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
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
        {source === "export" && <ExportPicker error={err("exportFiles")} />}
        {source === "pdf" && (
          <Field data-invalid={!!err("file")}>
            <FieldLabel htmlFor="file">PDF do seu perfil no LinkedIn</FieldLabel>
            <Input id="file" name="file" type="file" accept=".pdf,application/pdf" />
            <FieldDescription>
              No seu perfil, clique em <strong>Recursos</strong> → <strong>Salvar como PDF</strong>. É gerado na hora pelo próprio LinkedIn,
              sem barra lateral. Use esse arquivo, não um CV ou portfólio.
            </FieldDescription>
            {err("file") && <FieldError>{err("file")}</FieldError>}
          </Field>
        )}
        {source === "paste" && (
          <Field data-invalid={!!err("content")}>
            <FieldLabel htmlFor="content">Cole aqui a página do seu perfil</FieldLabel>
            <ol className="list-decimal space-y-0.5 pl-5 text-xs text-muted-foreground">
              <li>Clique em <strong>Abrir meu perfil</strong> (já logado no LinkedIn).</li>
              <li>Na página do perfil, pressione <strong>Cmd/Ctrl + A</strong> e depois <strong>Cmd/Ctrl + C</strong>.</li>
              <li>Volte aqui e cole com <strong>Cmd/Ctrl + V</strong>. Menus, anúncios e sugestões de pessoas são ignorados.</li>
            </ol>
            <Textarea id="content" name="content" rows={10} placeholder="Cole aqui o conteúdo copiado da página do seu perfil." />
            <FieldDescription>
              A página mostra só parte das experiências e competências. Para uma análise completa, abra “Exibir tudo” antes de copiar ou use
              o PDF.
            </FieldDescription>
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
          <Field className="sm:col-span-2">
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
      <SubmitButton size="lg" disabled={!aiReady} pendingLabel="Enviando…">{submitLabel}</SubmitButton>
    </form>
  );
}
