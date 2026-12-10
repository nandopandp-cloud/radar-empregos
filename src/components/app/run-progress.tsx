import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/** Feedback for long AI operations, driven by progress persisted in the DB. */
export function RunProgress({
  title,
  message,
  steps,
  currentStep,
  className,
}: {
  title: string;
  message?: string | null;
  steps?: string[];
  currentStep?: number;
  className?: string;
}) {
  return (
    <div className={cn("rounded-xl border bg-card p-6 sm:p-8", className)} role="status" aria-live="polite">
      <div className="flex items-start gap-4">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
          <Spinner className="size-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-medium">{title}</p>
          {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
          <p className="text-xs text-muted-foreground">
            Você pode sair desta página: o processamento continua e o resultado fica salvo.
          </p>
        </div>
      </div>
      {steps?.length ? (
        <ol className="mt-6 grid gap-2 sm:grid-cols-4">
          {steps.map((s, i) => {
            const state = currentStep === undefined ? "todo" : i < currentStep ? "done" : i === currentStep ? "active" : "todo";
            return (
              <li key={s} className="space-y-2">
                <div className={cn("h-1 rounded-full", state === "done" ? "bg-brand" : state === "active" ? "animate-pulse bg-brand/50" : "bg-muted")} />
                <p className={cn("text-xs", state === "todo" ? "text-muted-foreground" : "text-foreground")}>{s}</p>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
