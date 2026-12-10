export type JourneyState = {
  onboardingDone: boolean;
  profilePercent: number;
  hasDiagnostic: boolean;
  diagnosticRunning: boolean;
  hasMarketSearch: boolean;
  latestDiagnosticUsesMarket: boolean;
  latestDiagnosticId: string | null;
  project: { id: string; total: number; approved: number; validated: boolean; validationOutdated: boolean } | null;
};

export type NextAction = { title: string; description: string; href: string; cta: string };

/** Deterministic "next best step" along the four MVP modules. */
export function nextRecommendedAction(s: JourneyState): NextAction {
  if (!s.onboardingDone) {
    return {
      title: "Conclua seu perfil profissional",
      description: "Objetivos, experiências e a entrevista guiada são a base de tudo: a IA só escreve o que estiver registrado aqui.",
      href: "/app/onboarding",
      cta: "Continuar cadastro",
    };
  }
  if (!s.hasMarketSearch) {
    return {
      title: "Pesquise as vagas que você quer",
      description: "Vagas reais mostram quais palavras-chave, competências e títulos recrutadores usam para o seu cargo-alvo.",
      href: "/app/mercado",
      cta: "Pesquisar mercado",
    };
  }
  if (!s.hasDiagnostic) {
    return {
      title: s.diagnosticRunning ? "Seu diagnóstico está em andamento" : "Faça o diagnóstico do seu LinkedIn",
      description: "Uma leitura objetiva do perfil atual: pontos fortes, lacunas e recomendações priorizadas.",
      href: "/app/diagnostico",
      cta: s.diagnosticRunning ? "Acompanhar" : "Fazer diagnóstico",
    };
  }
  if (!s.latestDiagnosticUsesMarket && !s.project) {
    return {
      title: "Refaça o diagnóstico com dados de mercado",
      description: "Seu último diagnóstico não considerou vagas reais. Incluir uma pesquisa torna as recomendações mais precisas.",
      href: "/app/diagnostico",
      cta: "Novo diagnóstico",
    };
  }
  if (!s.project) {
    return {
      title: "Gere o perfil otimizado",
      description: "Headline, sobre, experiências e competências reescritos a partir do diagnóstico e do seu histórico.",
      href: s.latestDiagnosticId ? `/app/otimizacao?diagnostico=${s.latestDiagnosticId}` : "/app/otimizacao",
      cta: "Otimizar perfil",
    };
  }
  if (s.project.approved < s.project.total) {
    return {
      title: "Revise e aprove as seções",
      description: `${s.project.approved} de ${s.project.total} seções aprovadas. Ajuste o que não soar como você e aprove o restante.`,
      href: `/app/otimizacao/${s.project.id}`,
      cta: "Abrir editor",
    };
  }
  if (!s.project.validated || s.project.validationOutdated) {
    return {
      title: s.project.validated ? "Revalide o perfil otimizado" : "Valide o perfil otimizado",
      description: "Compare antes e depois com critérios explícitos e confira se nenhuma afirmação ficou sem respaldo.",
      href: `/app/otimizacao/${s.project.id}/validacao`,
      cta: "Validar",
    };
  }
  return {
    title: "Publique e acompanhe o mercado",
    description: "Exporte o texto aprovado para o LinkedIn. Repita a pesquisa de mercado periodicamente para manter as palavras-chave atuais.",
    href: `/app/otimizacao/${s.project.id}/validacao`,
    cta: "Exportar",
  };
}
