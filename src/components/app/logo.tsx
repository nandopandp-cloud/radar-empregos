import { cn } from "@/lib/utils";

export function Logo({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground" aria-hidden>
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M5 17 10 12l3 3 6-7" />
          <path d="M15 8h4v4" />
        </svg>
      </span>
      {withText ? <span className="text-sm font-semibold tracking-tight">LinkedIn Optimizer</span> : null}
    </span>
  );
}
