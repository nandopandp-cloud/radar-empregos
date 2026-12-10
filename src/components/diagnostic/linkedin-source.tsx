"use client";

import { ExternalLinkIcon, RefreshCwIcon } from "lucide-react";
import { useActionState, useState } from "react";
import { rediagnose } from "@/app/app/diagnostico/actions";
import { SubmitButton } from "@/components/app/submit-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { NewDiagnosticForm } from "@/components/diagnostic/new-diagnostic-form";
import { Button } from "@/components/ui/button";
import { initialActionState } from "@/lib/action-state";

export type CaptureView = { sourceLabel: string; capturedAt: string; chars: number; sections: number };

/**
 * The user's LinkedIn profile is the root of every diagnostic: once captured,
 * re-running is a single click; the content is captured again only when the
 * profile changes on LinkedIn.
 */
export function LinkedinSource({
  url,
  capture,
  searches,
  hasResume,
  aiReady,
}: {
  url: string | null;
  capture: CaptureView | null;
  searches: { id: string; label: string }[];
  hasResume: boolean;
  aiReady: boolean;
}) {
  const [updating, setUpdating] = useState(false);
  const [state, action] = useActionState(rediagnose, initialActionState);
  useActionFeedback(state);

  if (!capture) {
    return <NewDiagnosticForm aiReady={aiReady} hasResume={hasResume} searches={searches} defaultUrl={url ?? ""} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-lg border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          {url ? (
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1.5 truncate text-sm font-medium hover:underline">
              {url.replace(/^https?:\/\/(www\.)?/, "")} <ExternalLinkIcon className="size-3.5 shrink-0" />
            </a>
          ) : (
            <p className="text-sm font-medium">Perfil do LinkedIn</p>
          )}
          <p className="text-xs text-muted-foreground">
            Conteúdo capturado em {capture.capturedAt} · {capture.sourceLabel} · {capture.chars.toLocaleString("pt-BR")} caracteres ·{" "}
            {capture.sections} seções
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setUpdating((v) => !v)}>
          {updating ? "Cancelar atualização" : "Atualizar conteúdo"}
        </Button>
      </div>

      {updating ? (
        <NewDiagnosticForm
          aiReady={aiReady}
          hasResume={hasResume}
          searches={searches}
          defaultUrl={url ?? ""}
          submitLabel="Atualizar e refazer diagnóstico"
        />
      ) : (
        <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 space-y-1.5">
            <span className="text-sm font-medium">Comparar com pesquisa de mercado</span>
            <select name="jobSearchId" className="h-9 w-full rounded-md border bg-card px-3 text-sm" defaultValue={searches[0]?.id ?? ""}>
              <option value="">Sem pesquisa vinculada</option>
              {searches.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </label>
          <SubmitButton size="lg" disabled={!aiReady} pendingLabel="Iniciando…">
            <RefreshCwIcon /> Refazer diagnóstico
          </SubmitButton>
        </form>
      )}
      <p className="text-xs text-muted-foreground">
        Mudou algo no LinkedIn? Use “Atualizar conteúdo” para capturar a versão nova — o diagnóstico sempre parte da captura mais recente do
        seu perfil.
      </p>
    </div>
  );
}
