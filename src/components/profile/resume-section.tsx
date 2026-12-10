"use client";

import { FileTextIcon, RefreshCwIcon, UploadIcon } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { deleteResume, importResume, retryResumeParse, uploadResume } from "@/app/app/perfil/actions";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { StatusBadge } from "@/components/app/status-badge";
import { SubmitButton } from "@/components/app/submit-button";
import { runAction, useActionFeedback } from "@/components/app/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import type { ResumeExtraction } from "@/lib/ai/schemas";
import { initialActionState } from "@/lib/action-state";
import { formatDateTime } from "@/lib/format";
import { PROFICIENCY_LABELS } from "@/lib/labels";

export type ResumeItem = {
  id: string;
  fileName: string;
  sizeBytes: number;
  stored: boolean;
  parseStatus: string;
  parseError: string | null;
  parsed: ResumeExtraction | null;
  importedAt: string | null;
  createdAt: string;
};

export function ResumeUpload() {
  const [state, action] = useActionState(uploadResume, initialActionState);
  const [k, setK] = useState(0);
  const [name, setName] = useState("");
  useActionFeedback(state, () => {
    setK((x) => x + 1);
    setName("");
  });
  return (
    <form key={k} action={action} className="space-y-3">
      <label
        htmlFor="resume-file"
        className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-card px-6 py-8 text-center transition-colors hover:bg-muted/40"
      >
        <UploadIcon className="size-5 text-muted-foreground" />
        <span className="text-sm font-medium">{name || "Selecione seu currículo (PDF ou DOCX)"}</span>
        <span className="text-xs text-muted-foreground">Até 3,9 MB. O texto é extraído e analisado; nada é publicado.</span>
        <input
          id="resume-file"
          name="file"
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          onChange={(e) => setName(e.target.files?.[0]?.name ?? "")}
        />
      </label>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <SubmitButton disabled={!name} pendingLabel="Enviando e extraindo texto…">Enviar currículo</SubmitButton>
    </form>
  );
}

function ResumeReview({ item }: { item: ResumeItem }) {
  const p = item.parsed!;
  const [personal, setPersonal] = useState(true);
  const [exp, setExp] = useState<number[]>(p.experiences.map((_, i) => i));
  const [edu, setEdu] = useState<number[]>(p.education.map((_, i) => i));
  const [sk, setSk] = useState<number[]>(p.skills.map((_, i) => i));
  const [lg, setLg] = useState<number[]>(p.languages.map((_, i) => i));
  const [pending, start] = useTransition();
  const toggle = (set: React.Dispatch<React.SetStateAction<number[]>>, i: number) =>
    set((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));

  return (
    <div className="space-y-5 rounded-lg border bg-muted/30 p-4">
      <div>
        <p className="text-sm font-medium">Revise o que será importado</p>
        <p className="text-xs text-muted-foreground">Desmarque o que não estiver correto. Você poderá editar tudo depois.</p>
      </div>
      {(p.fullName || p.currentTitle) && (
        <Label className="flex items-start gap-2 font-normal">
          <Checkbox checked={personal} onCheckedChange={(v) => setPersonal(v === true)} />
          <span className="text-sm">
            Dados pessoais: {[p.fullName, p.currentTitle, [p.city, p.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
          </span>
        </Label>
      )}
      {p.experiences.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">Experiências ({p.experiences.length})</legend>
          {p.experiences.map((e, i) => (
            <Label key={i} className="flex items-start gap-2 font-normal">
              <Checkbox checked={exp.includes(i)} onCheckedChange={() => toggle(setExp, i)} />
              <span className="text-sm">
                {e.title} — {e.company}{" "}
                <span className="text-muted-foreground">({e.startDate ?? "?"} – {e.isCurrent ? "atual" : (e.endDate ?? "?")})</span>
              </span>
            </Label>
          ))}
        </fieldset>
      )}
      {p.education.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">Formação e certificações ({p.education.length})</legend>
          {p.education.map((e, i) => (
            <Label key={i} className="flex items-start gap-2 font-normal">
              <Checkbox checked={edu.includes(i)} onCheckedChange={() => toggle(setEdu, i)} />
              <span className="text-sm">{e.title} — {e.institution}</span>
            </Label>
          ))}
        </fieldset>
      )}
      {p.skills.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">Competências ({p.skills.length})</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {p.skills.map((s, i) => (
              <Label key={i} className="flex items-center gap-2 font-normal">
                <Checkbox checked={sk.includes(i)} onCheckedChange={() => toggle(setSk, i)} />
                <span className="text-sm">{s.name}</span>
              </Label>
            ))}
          </div>
        </fieldset>
      )}
      {p.languages.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">Idiomas</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {p.languages.map((l, i) => (
              <Label key={i} className="flex items-center gap-2 font-normal">
                <Checkbox checked={lg.includes(i)} onCheckedChange={() => toggle(setLg, i)} />
                <span className="text-sm">{l.language} · {PROFICIENCY_LABELS[l.proficiency]}</span>
              </Label>
            ))}
          </div>
        </fieldset>
      )}
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            await runAction(() =>
              importResume({ resumeId: item.id, personal, experiences: exp, education: edu, skills: sk, languages: lg }),
            );
          })
        }
      >
        {pending && <Spinner />} Importar selecionados
      </Button>
    </div>
  );
}

export function ResumeList({ items }: { items: ResumeItem[] }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-3">
      {items.map((r) => (
        <li key={r.id} className="space-y-3 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 gap-3">
              <FileTextIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{r.fileName}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(r.createdAt)} · {(r.sizeBytes / 1024).toFixed(0)} KB
                  {!r.stored && " · arquivo original não armazenado (Blob pendente)"}
                  {r.importedAt && " · importado"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={r.parseStatus} />
              {r.parseStatus === "failed" && (
                <Button variant="ghost" size="icon-sm" aria-label="Tentar novamente" onClick={() => runAction(() => retryResumeParse(r.id))}>
                  <RefreshCwIcon />
                </Button>
              )}
              <ConfirmDelete title="Remover currículo?" description={r.fileName} onConfirm={() => deleteResume(r.id)} />
            </div>
          </div>
          {(r.parseStatus === "queued" || r.parseStatus === "running") && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> Analisando o currículo com IA. Isso leva cerca de 30 segundos.
            </p>
          )}
          {r.parseStatus === "failed" && r.parseError && <p className="text-sm text-destructive">{r.parseError}</p>}
          {r.parseStatus === "completed" && r.parsed && !r.importedAt && <ResumeReview item={r} />}
        </li>
      ))}
    </ul>
  );
}
