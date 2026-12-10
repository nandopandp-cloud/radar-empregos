import { ArrowRightIcon, CheckIcon } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/app/logo";
import { Button } from "@/components/ui/button";

const MODULES = [
  {
    n: "01",
    title: "Diagnóstico do perfil",
    text: "Headline, Sobre, experiências, competências e seções complementares avaliados com uma rubrica explícita e um indicador de qualidade com composição transparente.",
  },
  {
    n: "02",
    title: "Inteligência de vagas",
    text: "Pesquisa de vagas reais em Portugal, Espanha, Brasil e oportunidades remotas, com palavras-chave, competências e títulos equivalentes medidos na amostra — com link para cada vaga.",
  },
  {
    n: "03",
    title: "Otimização do LinkedIn",
    text: "Alternativas de headline, Sobre em português, inglês e espanhol, experiências orientadas a resultado e competências recomendadas — tudo editável e aprovado por você.",
  },
  {
    n: "04",
    title: "Validação antes e depois",
    text: "Compare o perfil original e o otimizado: o que mudou, por quê, quais palavras-chave entraram e a aderência às vagas analisadas.",
  },
];

const PRINCIPLES = [
  "Nada de experiências, números ou certificações inventadas",
  "Frequências calculadas sobre vagas reais, com data e tamanho da amostra",
  "Fatos, inferências e sugestões sempre identificados",
  "Você revisa e aprova cada seção antes de usar",
];

export default function Home() {
  return (
    <div className="min-h-svh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/entrar">Entrar</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/criar-conta">Começar</Link>
          </Button>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-6 pb-20 pt-16 sm:pt-24">
          <div className="max-w-3xl space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-brand" aria-hidden />
              Posicionamento baseado em vagas reais
            </p>
            <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              Seu LinkedIn, posicionado para as vagas que você quer conquistar.
            </h1>
            <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground text-pretty">
              O LinkedIn Optimizer cruza a sua experiência real com o que empresas estão pedindo agora — em cada país e
              nível de senioridade — e reescreve o seu perfil para ser encontrado por recrutadores. Sem textos genéricos.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Button asChild size="lg">
                <Link href="/criar-conta">
                  Criar conta gratuita <ArrowRightIcon />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/entrar">Já tenho conta</Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto grid max-w-6xl gap-px overflow-hidden bg-border sm:grid-cols-2">
            {MODULES.map((m) => (
              <div key={m.n} className="space-y-3 bg-card p-8 sm:p-10">
                <span className="text-xs font-medium tabular text-brand">{m.n}</span>
                <h2 className="text-lg font-semibold tracking-tight">{m.title}</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">{m.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:grid-cols-[1fr_1.2fr]">
          <div className="space-y-3">
            <h2 className="text-2xl font-semibold tracking-tight text-balance">Inteligência artificial com regras claras.</h2>
            <p className="text-muted-foreground">
              A IA trabalha apenas com o que você viveu. Quando falta uma informação, ela pergunta — em vez de supor.
            </p>
          </div>
          <ul className="grid gap-3">
            {PRINCIPLES.map((p) => (
              <li key={p} className="flex items-start gap-3 rounded-lg border bg-card px-4 py-3 text-sm">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" />
                {p}
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-xs text-muted-foreground sm:flex-row sm:justify-between">
          <span>LinkedIn Optimizer</span>
          <span>Não afiliado ao LinkedIn. Indicadores internos não representam o algoritmo do LinkedIn.</span>
        </div>
      </footer>
    </div>
  );
}
