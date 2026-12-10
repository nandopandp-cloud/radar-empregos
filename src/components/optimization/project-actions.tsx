"use client";

import { RefreshCwIcon, ShieldCheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteProject, retryProject, startValidation } from "@/app/app/otimizacao/actions";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { runAction } from "@/components/app/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function ProjectActions({ id, canRetry }: { id: string; canRetry: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2">
      {canRetry && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => start(async () => void (await runAction(() => retryProject(id))))}>
          {pending ? <Spinner /> : <RefreshCwIcon />} Gerar seções pendentes
        </Button>
      )}
      <ConfirmDelete
        label="Excluir"
        title="Excluir este projeto de otimização?"
        description="Todas as seções, edições e a validação serão removidas."
        onConfirm={async () => {
          const res = await deleteProject(id);
          if (res.ok) router.replace("/app/otimizacao");
          return res;
        }}
      />
    </div>
  );
}

export function ValidateButton({ id, label = "Validar perfil otimizado", disabled }: { id: string; label?: string; disabled?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button disabled={pending || disabled} onClick={() => start(async () => void (await runAction(() => startValidation(id))))}>
      {pending ? <Spinner /> : <ShieldCheckIcon />} {label}
    </Button>
  );
}
