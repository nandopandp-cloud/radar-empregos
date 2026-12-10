"use client";

import { RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteComparison, deleteSearch, retrySearch } from "@/app/app/mercado/actions";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { runAction } from "@/components/app/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function SearchActions({ id, status, kind = "search" }: { id: string; status: string; kind?: "search" | "comparison" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2">
      {kind === "search" && status === "failed" && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => start(async () => void (await runAction(() => retrySearch(id))))}>
          {pending ? <Spinner /> : <RefreshCwIcon />} Tentar novamente
        </Button>
      )}
      <ConfirmDelete
        label="Excluir"
        title={kind === "search" ? "Excluir pesquisa?" : "Excluir comparação?"}
        description={kind === "search" ? "As vagas e palavras-chave desta pesquisa serão removidas." : undefined}
        onConfirm={async () => {
          const res = kind === "search" ? await deleteSearch(id) : await deleteComparison(id);
          if (res.ok) router.replace("/app/mercado");
          return res;
        }}
      />
    </div>
  );
}
