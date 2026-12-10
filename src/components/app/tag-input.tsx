"use client";

import { XIcon } from "lucide-react";
import { useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Free-form multi value input. Submits one hidden input per value. */
export function TagInput({
  name,
  defaultValue = [],
  placeholder,
  suggestions = [],
  max = 20,
  invalid,
  id,
}: {
  name: string;
  defaultValue?: string[];
  placeholder?: string;
  suggestions?: readonly string[];
  max?: number;
  invalid?: boolean;
  id?: string;
}) {
  const [values, setValues] = useState<string[]>(defaultValue);
  const [draft, setDraft] = useState("");
  const listId = useId();

  const add = (raw: string) => {
    const parts = raw.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    setValues((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (next.length >= max) break;
        if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p);
      }
      return next;
    });
    setDraft("");
  };

  const remaining = suggestions.filter((s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()));

  return (
    <div className="space-y-2">
      <div
        className={cn(
          "flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border bg-card px-2 py-1.5 focus-within:ring-[3px] focus-within:ring-ring/40",
          invalid && "border-destructive",
        )}
      >
        {values.map((v) => (
          <Badge key={v} variant="secondary" className="gap-1 pr-1 font-normal">
            {v}
            <button
              type="button"
              className="rounded-sm p-0.5 hover:bg-foreground/10"
              aria-label={`Remover ${v}`}
              onClick={() => setValues((prev) => prev.filter((x) => x !== v))}
            >
              <XIcon className="size-3" />
            </button>
            <input type="hidden" name={name} value={v} />
          </Badge>
        ))}
        <Input
          id={id}
          value={draft}
          list={suggestions.length ? listId : undefined}
          onChange={(e) => {
            const v = e.target.value;
            if (/[,;]/.test(v)) add(v);
            else setDraft(v);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && !draft && values.length) {
              setValues((prev) => prev.slice(0, -1));
            }
          }}
          onBlur={() => add(draft)}
          placeholder={values.length ? "" : placeholder}
          className="h-7 min-w-32 flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
          aria-invalid={invalid}
        />
      </div>
      {remaining.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {remaining.slice(0, 12).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="rounded-full border border-dashed px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:border-solid hover:bg-muted hover:text-foreground"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
