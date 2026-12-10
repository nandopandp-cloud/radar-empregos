import Link from "next/link";
import { Logo } from "@/components/app/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="w-fit">
          <Logo />
        </Link>
        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-sm">{children}</div>
        </div>
        <p className="text-xs text-muted-foreground">
          Seus dados ficam isolados na sua conta e nunca são usados para outros usuários.
        </p>
      </div>
      <aside className="relative hidden overflow-hidden border-l bg-sidebar lg:flex lg:flex-col lg:justify-center lg:px-16">
        <div className="max-w-md space-y-8">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Como funciona</p>
          <ol className="space-y-6">
            {[
              ["Conheça sua trajetória", "Importe o currículo e responda a uma entrevista adaptativa que revela resultados que não aparecem no papel."],
              ["Leia o mercado real", "Pesquisamos vagas publicadas nos países que você escolher e medimos quais competências e títulos aparecem de fato."],
              ["Reposicione o perfil", "Headline, Sobre, experiências e competências reescritos com base no seu histórico — sem inventar nada."],
              ["Compare e valide", "Veja o antes e depois, o que mudou, por quê, e a aderência às vagas analisadas."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-4">
                <span className="grid size-7 shrink-0 place-items-center rounded-full border bg-card text-xs font-medium tabular">{i + 1}</span>
                <div className="space-y-1">
                  <p className="text-sm font-medium">{t}</p>
                  <p className="text-sm leading-relaxed text-muted-foreground">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  );
}
