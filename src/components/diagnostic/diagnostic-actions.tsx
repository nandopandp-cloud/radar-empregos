"use client";

import { RefreshCwIcon, RotateCcwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useTransition } from "react";
import { deleteDiagnostic, rediagnose, retryDiagnostic } from "@/app/app/diagnostico/actions";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { SubmitButton } from "@/components/app/submit-button";
import { runAction, useActionFeedback } from "@/components/app/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { initialActionState } from "@/lib/action-state";

export function DiagnosticActions({ id, status, jobSearchId }: { id: string; status: string; jobSearchId: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, redo] = useActionState(rediagnose, initialActionState);
  useActionFeedback(state);
  return (
    <div className="flex items-center gap-2">
      {status === "completed" && (
        <form action={redo}>
          <input type="hidden" name="jobSearchId" value={jobSearchId ?? ""} />
          <SubmitButton variant="outline" size="sm" pendingLabel="Iniciando…">
            <RotateCcwIcon /> Refazer diagnóstico
          </SubmitButton>
        </form>
      )}
      {status === "failed" && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => start(async () => void (await runAction(() => retryDiagnostic(id))))}>
          {pending ? <Spinner /> : <RefreshCwIcon />} Tentar novamente
        </Button>
      )}
      <ConfirmDelete
        label="Excluir"
        title="Excluir diagnóstico?"
        description="O resultado será removido do histórico."
        onConfirm={async () => {
          const res = await deleteDiagnostic(id);
          if (res.ok) router.replace("/app/diagnostico");
          return res;
        }}
      />
    </div>
  );
}
