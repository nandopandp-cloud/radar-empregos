"use client";

import {
  CheckCircle2Icon,
  CircleIcon,
  HelpCircleIcon,
  LanguagesIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
} from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import {
  answerMissingInfo,
  confirmSkill,
  regenerateSection,
  saveSectionContent,
  selectHeadline,
  setSectionApproval,
  translate,
} from "@/app/app/otimizacao/actions";
import { CopyButton } from "@/components/app/copy-button";
import { StatusBadge } from "@/components/app/status-badge";
import { SubmitButton } from "@/components/app/submit-button";
import { runAction, useActionFeedback } from "@/components/app/use-action-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { SkillsOutput } from "@/lib/ai/schemas";
import { initialActionState } from "@/lib/action-state";
import { CONTENT_LANGUAGE_LABELS, SKILL_CATEGORY_LABELS, type ContentLanguage } from "@/lib/labels";
import { cn } from "@/lib/utils";

export type SectionView = {
  id: string;
  kind: "headline" | "about" | "experience" | "skills" | "other";
  label: string;
  language: ContentLanguage;
  originalText: string;
  content: string;
  details: unknown;
  rationale: string | null;
  keywords: string[];
  missingInfo: string[];
  status: string;
  error: string | null;
};

const LIMITS: Partial<Record<SectionView["kind"], number>> = { headline: 220, about: 2600, experience: 2000 };

function CharCount({ value, limit }: { value: string; limit?: number }) {
  if (!limit) return null;
  const over = value.length > limit;
  return (
    <span className={cn("text-xs tabular", over ? "font-medium text-destructive" : "text-muted-foreground")}>
      {value.length.toLocaleString("pt-BR")} / {limit.toLocaleString("pt-BR")}
      {over && " — acima do limite do LinkedIn"}
    </span>
  );
}

function RegenerateButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(regenerateSection, initialActionState);
  useActionFeedback(state, () => setOpen(false));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm"><RefreshCwIcon /> Regenerar</Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <form action={action} className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <p className="text-sm font-medium">Gerar nova versão</p>
          <Textarea name="instructions" rows={3} maxLength={600} placeholder="Opcional: ex. mais direto, destacar liderança, menos jargão…" />
          <SubmitButton size="sm" className="w-full" pendingLabel="Enviando…">Regenerar</SubmitButton>
        </form>
      </PopoverContent>
    </Popover>
  );
}

function TranslateMenu({ section }: { section: SectionView }) {
  if (!["headline", "about", "experience"].includes(section.kind)) return null;
  const targets = (Object.keys(CONTENT_LANGUAGE_LABELS) as ContentLanguage[]).filter((l) => l !== section.language);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm"><LanguagesIcon /> Idioma</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {targets.map((l) => (
          <DropdownMenuItem key={l} onSelect={() => runAction(() => translate(section.id, l))}>
            Gerar versão em {CONTENT_LANGUAGE_LABELS[l].toLowerCase()}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MissingInfoForm({ section }: { section: SectionView }) {
  const [state, action] = useActionState(answerMissingInfo, initialActionState);
  useActionFeedback(state);
  if (!section.missingInfo.length) return null;
  return (
    <Collapsible className="rounded-lg border border-warning/40 bg-warning-soft/50">
      <CollapsibleTrigger className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium">
        <HelpCircleIcon className="size-4 text-[oklch(0.55_0.13_70)]" />
        A IA precisa de {section.missingInfo.length} informação(ões) para melhorar esta seção
      </CollapsibleTrigger>
      <CollapsibleContent>
        <form action={action} className="space-y-3 px-4 pb-4">
          <input type="hidden" name="id" value={section.id} />
          {section.missingInfo.map((q, i) => (
            <label key={i} className="block space-y-1.5">
              <span className="text-sm">{q}</span>
              <Textarea name={`answer-${i}`} rows={2} className="bg-card" placeholder="Deixe em branco se não souber ou não se aplicar." />
            </label>
          ))}
          <SubmitButton size="sm" pendingLabel="Enviando…">Salvar respostas e regenerar</SubmitButton>
        </form>
      </CollapsibleContent>
    </Collapsible>
  );
}

function HeadlineAlternatives({ section }: { section: SectionView }) {
  const details = section.details as { alternatives: { text: string; focus: string; rationale: string; keywords: string[] }[]; selected: number } | null;
  const [pending, start] = useTransition();
  if (!details?.alternatives?.length) return null;
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Alternativas ({details.alternatives.length}) — escolha uma e ajuste se quiser</p>
      <div className="grid gap-2">
        {details.alternatives.map((a, i) => (
          <button
            key={i}
            type="button"
            disabled={pending}
            onClick={() => start(async () => void (await runAction(() => selectHeadline(section.id, i))))}
            className={cn(
              "rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/40",
              details.selected === i && "border-brand ring-2 ring-brand/15",
            )}
          >
            <div className="flex items-start gap-2">
              {details.selected === i ? <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-brand" /> : <CircleIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
              <div className="space-y-1">
                <p className="text-sm font-medium">{a.text}</p>
                <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground/80">{a.focus}.</span> {a.rationale}</p>
                <p className="text-[11px] tabular text-muted-foreground">{a.text.length} caracteres</p>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

const SKILL_STATUS = {
  in_profile: { label: "já no LinkedIn", className: "border-success/30 bg-success-soft/60" },
  evidenced: { label: "evidenciada no histórico", className: "border-brand/30 bg-brand-soft/60" },
  needs_confirmation: { label: "confirme se é verdadeira", className: "border-dashed border-warning/60" },
} as const;

function SkillsDetails({ details }: { details: SkillsOutput }) {
  return (
    <div className="space-y-4">
      {details.topFive.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">Fixar no topo</p>
          <div className="flex flex-wrap gap-1.5">{details.topFive.map((s) => <Badge key={s} className="bg-primary font-normal">{s}</Badge>)}</div>
        </div>
      )}
      {details.groups.map((g) => (
        <div key={g.category} className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">{SKILL_CATEGORY_LABELS[g.category]}</p>
          <div className="flex flex-wrap gap-1.5">
            {g.items.map((it) => (
              <span
                key={it.name}
                title={`${SKILL_STATUS[it.status].label}${it.evidence ? ` — ${it.evidence}` : ""}`}
                className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs", SKILL_STATUS[it.status].className)}
              >
                {it.name}
                {it.status === "needs_confirmation" && (
                  <button
                    type="button"
                    className="rounded-sm p-0.5 hover:bg-foreground/10"
                    aria-label={`Confirmar ${it.name}`}
                    onClick={() => runAction(() => confirmSkill(it.name, g.category))}
                  >
                    <PlusIcon className="size-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        {Object.values(SKILL_STATUS).map((s) => (
          <span key={s.label} className="flex items-center gap-1.5"><span className={cn("size-2.5 rounded-sm border", s.className)} />{s.label}</span>
        ))}
        <span>“+” confirma que você tem a competência e a adiciona ao seu perfil.</span>
      </div>
      {details.remove.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">Considere remover</p>
          <ul className="space-y-1 text-xs">{details.remove.map((r) => <li key={r.name}><span className="font-medium">{r.name}</span> — <span className="text-muted-foreground">{r.reason}</span></li>)}</ul>
        </div>
      )}
    </div>
  );
}

const AREA_LABEL: Record<string, string> = {
  education: "Formação",
  certifications: "Certificações",
  languages: "Idiomas",
  projects: "Projetos",
  publications: "Publicações",
  featured: "Em destaque",
  recommendations: "Recomendações",
};

function OtherDetails({ details }: { details: { recommendations: { area: string; recommendation: string; rationale: string }[] } }) {
  return (
    <ul className="divide-y">
      {details.recommendations.map((r, i) => (
        <li key={i} className="grid gap-1 py-3 sm:grid-cols-[130px_1fr]">
          <span className="text-xs font-medium text-muted-foreground">{AREA_LABEL[r.area] ?? r.area}</span>
          <div className="space-y-0.5">
            <p className="text-sm">{r.recommendation}</p>
            <p className="text-xs text-muted-foreground">{r.rationale}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function SectionEditor({ section }: { section: SectionView }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.content);
  const [state, action] = useActionState(saveSectionContent, initialActionState);
  const [approving, start] = useTransition();
  useActionFeedback(state, () => setEditing(false));

  const busy = section.status === "generating" || section.status === "pending";
  const limit = LIMITS[section.kind];
  const approved = section.status === "approved";
  const structured = section.kind === "skills" || section.kind === "other";
  const title =
    section.kind === "experience" && section.details && typeof section.details === "object" && "title" in section.details
      ? String((section.details as { title: string }).title)
      : null;

  return (
    <article id={`s-${section.id}`} className={cn("scroll-mt-20 rounded-xl border bg-card", approved && "border-success/40")}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-sm font-semibold">{section.label}</h3>
          <StatusBadge status={section.status} />
        </div>
        {!busy && section.status !== "failed" && (
          <div className="flex flex-wrap items-center gap-1.5">
            <TranslateMenu section={section} />
            {!structured && <CopyButton text={title ? `${title}\n\n${section.content}` : section.content} />}
            {!structured && !editing && (
              <Button variant="outline" size="sm" onClick={() => { setDraft(section.content); setEditing(true); }}><PencilIcon /> Editar</Button>
            )}
            <RegenerateButton id={section.id} />
            <Button
              size="sm"
              variant={approved ? "secondary" : "default"}
              disabled={approving}
              onClick={() => start(async () => void (await runAction(() => setSectionApproval(section.id, !approved))))}
            >
              {approving ? <Spinner /> : <CheckCircle2Icon />}
              {approved ? "Aprovada" : "Aprovar"}
            </Button>
          </div>
        )}
        {section.status === "failed" && <RegenerateButton id={section.id} />}
      </header>

      {busy ? (
        <div className="flex items-center gap-3 px-5 py-10 text-sm text-muted-foreground">
          <Spinner /> {section.status === "pending" ? "Aguardando geração…" : "Escrevendo com base no seu histórico e nas vagas analisadas…"}
        </div>
      ) : section.status === "failed" ? (
        <p className="px-5 py-6 text-sm text-destructive">{section.error ?? "Falha ao gerar esta seção."}</p>
      ) : (
        <div className="grid gap-0 lg:grid-cols-2">
          <div className="space-y-2 border-b p-5 lg:border-r lg:border-b-0">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Original</p>
            {section.originalText.trim() ? (
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{section.originalText}</p>
            ) : (
              <p className="text-sm italic text-muted-foreground">Seção vazia ou ausente no perfil atual.</p>
            )}
          </div>
          <div className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wider text-brand">Sugerido</p>
              {!structured && <CharCount value={editing ? draft : section.content} limit={limit} />}
            </div>
            {section.kind === "headline" && !editing && <HeadlineAlternatives section={section} />}
            {section.kind === "skills" && section.details ? <SkillsDetails details={section.details as SkillsOutput} /> : null}
            {section.kind === "other" && section.details ? <OtherDetails details={section.details as never} /> : null}
            {!structured &&
              (editing ? (
                <form action={action} className="space-y-3">
                  <input type="hidden" name="id" value={section.id} />
                  <Textarea name="content" value={draft} onChange={(e) => setDraft(e.target.value)} rows={section.kind === "headline" ? 3 : 14} className="text-sm leading-relaxed" />
                  {state.fieldErrors?.content && <p className="text-xs text-destructive">{state.fieldErrors.content[0]}</p>}
                  <div className="flex gap-2">
                    <SubmitButton size="sm" pendingLabel="Salvando…">Salvar edição</SubmitButton>
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setDraft(section.content); }}>Cancelar</Button>
                  </div>
                </form>
              ) : (
                section.kind !== "headline" && (
                  <div className="space-y-1">
                    {title && <p className="text-sm font-semibold">{title}</p>}
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">{section.content}</p>
                  </div>
                )
              ))}
          </div>
        </div>
      )}

      {!busy && section.status !== "failed" && (section.rationale || section.keywords.length > 0 || section.missingInfo.length > 0) && (
        <footer className="space-y-3 border-t bg-muted/20 px-5 py-4">
          {section.rationale && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">Por que mudou: </span>
              {section.rationale}
            </p>
          )}
          {section.keywords.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium">Palavras-chave:</span>
              {section.keywords.map((k) => <Badge key={k} variant="outline" className="h-5 font-normal">{k}</Badge>)}
            </div>
          )}
          <MissingInfoForm section={section} />
        </footer>
      )}
    </article>
  );
}
