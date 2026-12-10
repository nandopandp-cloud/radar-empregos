# radar-empregos · LinkedIn Optimizer

Plataforma para transformar o perfil do LinkedIn em um perfil coerente com as vagas em que você quer ser encontrado. Ela faz isso em quatro módulos: **diagnóstico do perfil**, **inteligência de vagas**, **otimização** e **validação**.

A IA só reescreve o que está registrado no seu histórico. Ela não inventa experiências, resultados, certificações nem competências. Quando falta uma informação, ela pergunta.

## Stack

| Camada | Tecnologia |
| --- | --- |
| App | Next.js 16 (App Router, Cache Components), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui |
| Banco | Neon Postgres + Drizzle ORM (migrations com drizzle-kit) |
| Autenticação | Better Auth (e-mail e senha), sessões persistidas no Postgres |
| Arquivos | Vercel Blob (privado); nenhum binário vai para o Postgres |
| IA | Anthropic API (somente no backend), saídas estruturadas validadas com Zod |
| Deploy | Vercel (GitHub → Development / Preview / Production) |

## Rodando localmente

```bash
pnpm install
cp .env.example .env.local        # preencha os valores (veja abaixo)
pnpm db:dev                        # Postgres local sem Docker (PGlite), porta 54329
pnpm db:migrate                    # aplica as migrations
pnpm dev                           # http://localhost:3000
```

Se preferir usar uma branch do Neon em vez do Postgres local, coloque as URLs dela em `.env.local` e pule o `pnpm db:dev`.

### Variáveis de ambiente

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` | Conexão **pooled** do Neon (host com `-pooler`), usada pela aplicação. |
| `DATABASE_URL_UNPOOLED` | Conexão **direta** do Neon, usada só pelo `drizzle-kit` nas migrations. |
| `BETTER_AUTH_SECRET` | Segredo das sessões (`openssl rand -base64 32`). Use um diferente por ambiente. |
| `BETTER_AUTH_URL` | URL pública do ambiente. Em Preview, `VERCEL_URL` é usado automaticamente. |
| `ANTHROPIC_API_KEY` | Chave da Anthropic API. Sem ela, os recursos de IA aparecem como **pendentes**. |
| `ANTHROPIC_MODEL` | Opcional. Padrão: `claude-opus-5-5`. |
| `AI_MONTHLY_BUDGET_USD` | Limite mensal estimado de gasto com IA por usuário (padrão 10; `0` desativa). |
| `BLOB_READ_WRITE_TOKEN` | Token do Vercel Blob. Sem ele, o texto dos documentos é salvo mas o arquivo original não. |

Use SSL `sslmode=verify-full` nas URLs do Neon.

## Deploy na Vercel

1. Importe o repositório do GitHub na Vercel.
2. Conecte o Neon pela integração da Vercel (ela cria `DATABASE_URL` e `DATABASE_URL_UNPOOLED`). O ideal é usar uma branch do Neon por ambiente.
3. Crie um Blob store no projeto (ele cria `BLOB_READ_WRITE_TOKEN`).
4. Cadastre `BETTER_AUTH_SECRET`, `ANTHROPIC_API_KEY` e `AI_MONTHLY_BUDGET_USD` em Development, Preview e Production. Em Production, defina também `BETTER_AUTH_URL` com o domínio final.
5. Em **Build Command**, use `pnpm vercel-build`. Ele roda `drizzle-kit migrate` (pela conexão direta) antes do `next build`.

As análises com IA rodam em segundo plano (`after()`), com o progresso gravado no banco. As páginas de IA declaram `maxDuration = 300`. Se as pesquisas de mercado com muitas vagas atingirem esse limite, aumente o valor em um plano que permita.

## Scripts

| Comando | O que faz |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Next.js |
| `pnpm typecheck` / `pnpm lint` | TypeScript e ESLint |
| `pnpm test` | Vitest: testes unitários (pontuação, agregação de vagas, exportação) e de integração (isolamento entre usuários nas server actions, em Postgres em memória) |
| `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:studio` | Drizzle Kit |
| `pnpm db:dev` | Postgres local (PGlite); `--memory` para não persistir |

## Princípios

- **Isolamento**: toda operação resolve o usuário pela sessão no servidor e filtra por `user_id`. O frontend nunca informa o usuário.
- **Sem dados simulados**: integração ausente aparece como "pendente". Vagas só são registradas se a URL veio de fato das ferramentas de busca, e as frequências de palavras-chave são calculadas em código, nunca estimadas pela IA.
- **Indicadores transparentes**: cada nota mostra critérios, pesos e método (cálculo objetivo ou rubrica da IA). Ela não é métrica do LinkedIn nem probabilidade de contratação.
- **Revisão humana**: cada seção otimizada traz o original, a sugestão, a justificativa e as palavras-chave, e só entra na exportação com aprovação (rascunhos vão marcados).
