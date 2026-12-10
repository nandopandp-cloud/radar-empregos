"use client";

import { RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteDiagnostic, retryDiagnostic } from "@/app/app/diagnostico/actions";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { runAction } from "@/components/app/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function DiagnosticActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2">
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
