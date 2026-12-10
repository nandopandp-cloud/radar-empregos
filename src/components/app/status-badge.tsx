import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const MAP: Record<string, { label: string; className: string }> = {
  queued: { label: "Na fila", className: "bg-muted text-muted-foreground" },
  running: { label: "Processando", className: "bg-brand-soft text-brand" },
  generating: { label: "Gerando", className: "bg-brand-soft text-brand" },
  pending: { label: "Pendente", className: "bg-muted text-muted-foreground" },
  completed: { label: "Concluído", className: "bg-success-soft text-success" },
  draft: { label: "Rascunho", className: "bg-warning-soft text-[oklch(0.5_0.12_70)]" },
  approved: { label: "Aprovado", className: "bg-success-soft text-success" },
  failed: { label: "Falhou", className: "bg-destructive/10 text-destructive" },
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const s = MAP[status] ?? { label: status, className: "" };
  return (
    <Badge variant="secondary" className={cn("border-0 font-medium", s.className, className)}>
      {(status === "running" || status === "generating") && (
        <span className="mr-0.5 size-1.5 animate-pulse rounded-full bg-current" aria-hidden />
      )}
      {s.label}
    </Badge>
  );
}
