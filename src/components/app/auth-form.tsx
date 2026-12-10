"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { signIn, signUp } from "@/lib/auth-client";

const signUpSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome completo."),
  email: z.email("E-mail inválido."),
  password: z.string().min(8, "A senha precisa ter ao menos 8 caracteres."),
});
const signInSchema = signUpSchema.pick({ email: true, password: true });

type Errors = Partial<Record<"name" | "email" | "password" | "form", string>>;

const AUTH_ERRORS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha incorretos.",
  USER_ALREADY_EXISTS: "Já existe uma conta com este e-mail.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com este e-mail.",
  PASSWORD_TOO_SHORT: "A senha precisa ter ao menos 8 caracteres.",
};

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const params = useSearchParams();
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = (mode === "sign-up" ? signUpSchema : signInSchema).safeParse(raw);
    if (!parsed.success) {
      const fe = z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined>;
      setErrors({ name: fe.name?.[0], email: fe.email?.[0], password: fe.password?.[0] });
      return;
    }
    setErrors({});
    setPending(true);
    const data = parsed.data as z.infer<typeof signUpSchema>;
    const res =
      mode === "sign-up"
        ? await signUp.email({ name: data.name, email: data.email, password: data.password })
        : await signIn.email({ email: data.email, password: data.password });
    if (res.error) {
      setPending(false);
      setErrors({ form: AUTH_ERRORS[res.error.code ?? ""] ?? res.error.message ?? "Não foi possível continuar." });
      return;
    }
    const next = params.get("next");
    router.replace(mode === "sign-up" ? "/app/onboarding" : next?.startsWith("/app") ? next : "/app");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">
          {mode === "sign-up" ? "Crie sua conta" : "Entre na sua conta"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {mode === "sign-up"
            ? "Comece pelo seu perfil profissional. Leva poucos minutos."
            : "Continue de onde parou."}
        </p>
      </div>
      <FieldGroup>
        {mode === "sign-up" && (
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="name">Nome completo</FieldLabel>
            <Input id="name" name="name" autoComplete="name" aria-invalid={!!errors.name} />
            {errors.name && <FieldError>{errors.name}</FieldError>}
          </Field>
        )}
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">E-mail</FieldLabel>
          <Input id="email" name="email" type="email" autoComplete="email" aria-invalid={!!errors.email} />
          {errors.email && <FieldError>{errors.email}</FieldError>}
        </Field>
        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="password">Senha</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
            aria-invalid={!!errors.password}
          />
          {mode === "sign-up" && !errors.password && <FieldDescription>Mínimo de 8 caracteres.</FieldDescription>}
          {errors.password && <FieldError>{errors.password}</FieldError>}
        </Field>
      </FieldGroup>
      {errors.form && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending && <Spinner />}
        {mode === "sign-up" ? "Criar conta" : "Entrar"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {mode === "sign-up" ? (
          <>
            Já tem conta?{" "}
            <Link href="/entrar" className="font-medium text-foreground underline-offset-4 hover:underline">
              Entrar
            </Link>
          </>
        ) : (
          <>
            Ainda não tem conta?{" "}
            <Link href="/criar-conta" className="font-medium text-foreground underline-offset-4 hover:underline">
              Criar conta
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
