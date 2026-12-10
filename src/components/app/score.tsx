import { Badge } from "@/components/ui/badge";
import type { ScoreBreakdown } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

export function scoreTone(value: number) {
  if (value >= 75) return "text-success";
  if (value >= 50) return "text-brand";
  return "text-[oklch(0.55_0.15_50)]";
}

/** Circular indicator. Always paired with an explanation of its composition. */
export function ScoreRing({
  value,
  size = 96,
  label,
}: {
  value: number | null;
  size?: number;
  label?: string;
}) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        {value !== null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--brand)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v / 100)}
            className="transition-[stroke-dashoffset] duration-700"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn("text-2xl font-semibold tabular", value === null && "text-muted-foreground")}>
          {value === null ? "—" : value}
        </span>
        {label ? <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span> : null}
      </div>
      <span className="sr-only">{value === null ? "Sem nota" : `${value} de 100`}</span>
    </div>
  );
}

export function Meter({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)} role="presentation">
      <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function ScoreBreakdownList({ breakdown, compareTo }: { breakdown: ScoreBreakdown; compareTo?: ScoreBreakdown }) {
  return (
    <div className="space-y-4">
      <ul className="divide-y">
        {breakdown.criteria.map((c) => {
          const before = compareTo?.criteria.find((x) => x.key === c.key);
          return (
            <li key={c.key} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:gap-6">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{c.label}</span>
                  <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal text-muted-foreground">
                    peso {c.weight}%
                  </Badge>
                  <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal text-muted-foreground">
                    {c.method === "deterministic" ? "cálculo objetivo" : "rubrica da IA"}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{c.explanation}</p>
              </div>
              <div className="flex items-center gap-3 sm:w-48">
                <Meter value={c.value} />
                <span className="w-16 text-right text-sm tabular">
                  {before ? <span className="mr-1 text-muted-foreground line-through">{before.value}</span> : null}
                  <span className="font-medium">{c.value}</span>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="rounded-md bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">{breakdown.disclaimer}</p>
    </div>
  );
}
