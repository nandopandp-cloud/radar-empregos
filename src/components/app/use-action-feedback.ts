"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import type { ActionState } from "@/lib/action-state";

/** Shows a toast whenever an action state changes. */
export function useActionFeedback(state: ActionState, onSuccess?: (s: ActionState) => void) {
  const last = useRef<ActionState | null>(null);
  useEffect(() => {
    if (state === last.current || (!state.ok && !state.error)) return;
    last.current = state;
    if (state.ok) {
      if (state.message) toast.success(state.message);
      onSuccess?.(state);
    } else if (state.error) toast.error(state.error);
  }, [state, onSuccess]);
}

/** Runs a server action that is not tied to a form and reports the result. */
export async function runAction(fn: () => Promise<ActionState>) {
  const res = await fn();
  if (res.ok) {
    if (res.message) toast.success(res.message);
  } else toast.error(res.error ?? "Não foi possível concluir a operação.");
  return res;
}
