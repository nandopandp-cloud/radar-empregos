"use server";

import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionError, fromZodError, type ActionState } from "@/lib/action-state";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { professionalProfiles } from "@/lib/db/schema";
import { CONTENT_LANGUAGES, WRITING_TONE_KEYS } from "@/lib/labels";
import { requireUserForAction } from "@/lib/session";

function authError(e: unknown, fallback: string): ActionState {
  if (e instanceof APIError) {
    const code = (e.body as { code?: string } | undefined)?.code;
    if (code === "INVALID_PASSWORD") return { ok: false, error: "Senha atual incorreta.", fieldErrors: { currentPassword: ["Senha atual incorreta."] } };
    if (code === "PASSWORD_TOO_SHORT") return { ok: false, error: "A nova senha deve ter ao menos 8 caracteres." };
    return { ok: false, error: e.message || fallback };
  }
  return actionError(e);
}

export async function updateAccountName(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await requireUserForAction();
    const parsed = z
      .object({ name: z.string().trim().min(2, "Informe seu nome.").max(120) })
      .safeParse({ name: formData.get("name") ?? "" });
    if (!parsed.success) return fromZodError(parsed.error);
    await auth.api.updateUser({ headers: await headers(), body: { name: parsed.data.name } });
    revalidatePath("/app", "layout");
    return { ok: true, message: "Nome atualizado." };
  } catch (e) {
    return authError(e, "Não foi possível atualizar o nome.");
  }
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Informe a senha atual."),
    newPassword: z.string().min(8, "Mínimo de 8 caracteres.").max(128),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ["confirm"], message: "As senhas não coincidem." });

export async function changePassword(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await requireUserForAction();
    const parsed = passwordSchema.safeParse(Object.fromEntries(["currentPassword", "newPassword", "confirm"].map((k) => [k, formData.get(k) ?? ""])));
    if (!parsed.success) return fromZodError(parsed.error);
    await auth.api.changePassword({
      headers: await headers(),
      body: { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword, revokeOtherSessions: true },
    });
    return { ok: true, message: "Senha alterada. Outras sessões foram encerradas." };
  } catch (e) {
    return authError(e, "Não foi possível alterar a senha.");
  }
}

/** Deletes the account and, by cascade, every piece of the user's data. Requires the password. */
export async function deleteAccount(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await requireUserForAction();
    const password = String(formData.get("password") ?? "");
    if (!password) return { ok: false, error: "Informe sua senha.", fieldErrors: { password: ["Informe sua senha."] } };
    if (formData.get("confirmText") !== "EXCLUIR") {
      return { ok: false, error: 'Digite "EXCLUIR" para confirmar.', fieldErrors: { confirmText: ['Digite "EXCLUIR".'] } };
    }
    await auth.api.deleteUser({ headers: await headers(), body: { password } });
  } catch (e) {
    return authError(e, "Não foi possível excluir a conta.");
  }
  redirect("/");
}

const preferencesSchema = z.object({
  defaultContentLanguage: z.enum(CONTENT_LANGUAGES as [string, ...string[]]),
  writingTone: z.enum(WRITING_TONE_KEYS as [string, ...string[]]),
});

export async function savePreferences(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = preferencesSchema.safeParse({
      defaultContentLanguage: formData.get("defaultContentLanguage"),
      writingTone: formData.get("writingTone"),
    });
    if (!parsed.success) return fromZodError(parsed.error);
    const values = {
      defaultContentLanguage: parsed.data.defaultContentLanguage as "pt" | "en" | "es",
      writingTone: parsed.data.writingTone,
    };
    const existing = await db.query.professionalProfiles.findFirst({
      where: eq(professionalProfiles.userId, user.id),
      columns: { id: true },
    });
    if (existing) await db.update(professionalProfiles).set(values).where(eq(professionalProfiles.id, existing.id));
    else await db.insert(professionalProfiles).values({ userId: user.id, ...values });
    revalidatePath("/app", "layout");
    return { ok: true, message: "Preferências salvas." };
  } catch (e) {
    return actionError(e);
  }
}
