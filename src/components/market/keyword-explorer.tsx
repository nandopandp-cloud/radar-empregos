"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { KeywordStat } from "@/lib/scoring/market";

const CATS = [
  ["all", "Todas"],
  ["hard_skill", "Competências técnicas"],
  ["soft_skill", "Comportamentais"],
  ["tool", "Ferramentas"],
  ["methodology", "Metodologias"],
  ["responsibility", "Responsabilidades"],
  ["language", "Idiomas"],
] as const;

export function KeywordExplorer({ keywords, sampleSize }: { keywords: KeywordStat[]; sampleSize: number }) {
  const [cat, setCat] = useState<(typeof CATS)[number][0]>("all");
  const [onlyRequired, setOnlyRequired] = useState(false);
  const list = keywords.filter(
    (k) => (cat === "all" || k.category === cat) && (!onlyRequired || k.requiredCount / Math.max(1, k.listingCount) >= 0.5),
  );
  const available = new Set(keywords.map((k) => k.category));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {CATS.filter(([v]) => v === "all" || available.has(v as KeywordStat["category"])).map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => setCat(v)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs transition-colors",
              cat === v ? "border-foreground bg-foreground text-background" : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {l}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={onlyRequired} onChange={(e) => setOnlyRequired(e.target.checked)} className="accent-[var(--brand)]" />
          Somente majoritariamente obrigatórias
        </label>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Termo</th>
              <th className="px-3 py-2 font-medium">Frequência</th>
              <th className="px-3 py-2 text-right font-medium">Obrigatória</th>
              <th className="px-3 py-2 text-right font-medium">Desejável</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {list.map((k) => (
              <tr key={k.canonical} className="align-top">
                <td className="px-3 py-2.5">
                  <p className="font-medium">{k.canonical}</p>
                  {k.aliases.length > 0 && (
                    <p className="mt-0.5 text-xs text-muted-foreground">também: {k.aliases.slice(0, 5).join(", ")}</p>
                  )}
                </td>
                <td className="min-w-44 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${k.frequency * 100}%` }} />
                    </div>
                    <span className="w-20 text-right text-xs tabular text-muted-foreground">
                      {k.listingCount}/{sampleSize} · {Math.round(k.frequency * 100)}%
                    </span>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-right tabular">{k.requiredCount}</td>
                <td className="px-3 py-2.5 text-right tabular">{k.desiredCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="p-4 text-sm text-muted-foreground">Nenhum termo nesta categoria.</p>}
      </div>
      <p className="text-xs text-muted-foreground">
        Frequências contadas pelo sistema nas {sampleSize} vagas extraídas. <Badge variant="outline" className="h-4 px-1 text-[10px]">obrigatória</Badge> = listada
        entre os requisitos obrigatórios do anúncio.
      </p>
    </div>
  );
}
