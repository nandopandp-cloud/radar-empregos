import { z } from "zod";

export type ActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Optional payload (e.g. created id) */
  data?: Record<string, unknown>;
};

export const initialActionState: ActionState = {};

export function fromZodError(error: z.ZodError): ActionState {
  return {
    ok: false,
    error: "Revise os campos destacados.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}

export function actionError(error: unknown): ActionState {
  const message = error instanceof Error ? error.message : "Não foi possível concluir a operação.";
  return { ok: false, error: message };
}
