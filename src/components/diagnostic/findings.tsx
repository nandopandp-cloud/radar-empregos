import { CheckIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const BASIS = {
  fact: { label: "fato", className: "bg-success-soft text-success" },
  inference: { label: "inferência", className: "bg-brand-soft text-brand" },
  suggestion: { label: "sugestão", className: "bg-warning-soft text-[oklch(0.5_0.12_70)]" },
  market_data: { label: "dados de mercado", className: "bg-brand-soft text-brand" },
} as const;

export function BasisBadge({ basis }: { basis: keyof typeof BASIS | string }) {
  const b = BASIS[basis as keyof typeof BASIS] ?? { label: basis, className: "" };
  return (
    <Badge variant="secondary" className={cn("h-5 border-0 px-1.5 text-[10px] font-medium", b.className)}>
      {b.label}
    </Badge>
  );
}

export function FindingList({ items, empty }: { items: { text: string; basis: string }[]; empty?: string }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">{empty ?? "Nada a destacar."}</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((f, i) => (
        <li key={i} className="flex items-start gap-2 text-sm leading-relaxed">
          <span className="mt-[7px] size-1 shrink-0 rounded-full bg-muted-foreground/60" aria-hidden />
          <span className="flex-1">
            {f.text} <BasisBadge basis={f.basis} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Checklist({ items }: { items: { label: string; ok: boolean; points?: number }[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {items.map((i) => (
        <li key={i.label} className="flex items-start gap-2 text-sm">
          {i.ok ? <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" /> : <XIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
          <span className={i.ok ? "" : "text-muted-foreground"}>{i.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function TermChips({ terms, tone }: { terms: string[]; tone: "ok" | "missing" }) {
  if (!terms.length) return <p className="text-sm text-muted-foreground">—</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {terms.map((t) => (
        <Badge
          key={t}
          variant="outline"
          className={cn("font-normal", tone === "ok" ? "border-success/30 bg-success-soft/60" : "border-dashed text-muted-foreground")}
        >
          {t}
        </Badge>
      ))}
    </div>
  );
}
