import { z } from "zod";

/*
 * Schemas used with structured outputs. Keep them simple (no numeric bounds,
 * no regex) — constraints are enforced in code after parsing.
 */

const seniority = z.enum([
  "intern",
  "junior",
  "mid",
  "senior",
  "lead",
  "manager",
  "head",
  "director",
  "vp",
  "c_level",
]);

const proficiency = z.enum(["basic", "intermediate", "advanced", "fluent", "native"]);
const skillCategory = z.enum(["technical", "leadership", "strategic", "behavioral", "tools"]);

/* ----------------------------- Career Analyst ----------------------------- */

export const resumeExtractionSchema = z.object({
  fullName: z.string().nullable(),
  currentTitle: z.string().nullable(),
  country: z.string().nullable(),
  city: z.string().nullable(),
  summary: z.string().nullable(),
  experiences: z.array(
    z.object({
      company: z.string(),
      title: z.string(),
      location: z.string().nullable(),
      startDate: z.string().nullable().describe("YYYY-MM ou null"),
      endDate: z.string().nullable().describe("YYYY-MM ou null"),
      isCurrent: z.boolean(),
      companyContext: z.string().nullable(),
      responsibilities: z.string().nullable(),
      deliveries: z.string().nullable(),
      results: z.string().nullable(),
      technologies: z.array(z.string()),
      competencies: z.array(z.string()),
      peopleLed: z.number().nullable(),
    }),
  ),
  education: z.array(
    z.object({
      kind: z.enum(["degree", "certification", "course"]),
      institution: z.string(),
      title: z.string(),
      field: z.string().nullable(),
      startYear: z.number().nullable(),
      endYear: z.number().nullable(),
    }),
  ),
  skills: z.array(z.object({ name: z.string(), category: skillCategory })),
  languages: z.array(z.object({ language: z.string(), proficiency })),
});
export type ResumeExtraction = z.infer<typeof resumeExtractionSchema>;

export const interviewTurnSchema = z.object({
  facts: z
    .array(
      z.object({
        kind: z.enum([
          "achievement",
          "metric",
          "leadership",
          "scope",
          "decision",
          "skill",
          "other",
        ]),
        statement: z
          .string()
          .describe("Fato em 1 frase, fiel ao que a pessoa disse, sem exagero"),
        company: z
          .string()
          .nullable()
          .describe("Empresa da experiência a que o fato se refere, se clara"),
      }),
    )
    .describe("Somente fatos declarados explicitamente na ÚLTIMA resposta"),
  nextQuestion: z.string().describe("Próxima pergunta, específica e adaptativa"),
  questionPurpose: z.string().describe("Por que essa pergunta importa para o perfil"),
  done: z.boolean().describe("true quando já há informação suficiente"),
});
export type InterviewTurn = z.infer<typeof interviewTurnSchema>;

/* ----------------------------- LinkedIn parse ----------------------------- */

export const linkedinSnapshotSchema = z.object({
  headline: z.string(),
  about: z.string(),
  location: z.string(),
  experiences: z.array(
    z.object({
      title: z.string(),
      company: z.string(),
      period: z.string(),
      description: z.string(),
    }),
  ),
  skills: z.array(z.string()),
  featured: z.array(z.string()),
  education: z.array(z.string()),
  certifications: z.array(z.string()),
  languages: z.array(z.string()),
  recommendationsCount: z.number().nullable(),
  hasCustomPhoto: z.boolean().nullable(),
  hasCustomBanner: z.boolean().nullable(),
});

/* ---------------------------- Quality Analyst ----------------------------- */

const basis = z
  .enum(["fact", "inference", "suggestion"])
  .describe(
    "fact = observado no perfil/dados; inference = dedução; suggestion = recomendação",
  );

const finding = z.object({ text: z.string(), basis });

export const diagnosticSchema = z.object({
  summary: z.string().describe("Leitura executiva do perfil em 3-4 frases"),
  sections: z.array(
    z.object({
      key: z.enum(["headline", "about", "experience", "skills", "featured", "complementary"]),
      score: z.number().describe("0 a 10, conforme a rubrica"),
      assessment: z.string(),
      strengths: z.array(z.string()),
      weaknesses: z.array(z.string()),
    }),
  ),
  strengths: z.array(finding),
  weaknesses: z.array(finding),
  missing: z.array(finding),
  positioningIssues: z.array(finding),
  inconsistencies: z.array(finding),
  opportunities: z.array(finding),
  recommendations: z.array(
    z.object({
      priority: z.enum(["high", "medium", "low"]),
      section: z.string(),
      title: z.string(),
      action: z.string(),
      rationale: z.string(),
      basis,
    }),
  ),
  objectiveFit: z.object({
    score: z.number().describe("0 a 10: aderência do perfil aos objetivos declarados"),
    explanation: z.string(),
  }),
  photoBannerGuidance: z.string(),
});
export type DiagnosticOutput = z.infer<typeof diagnosticSchema>;

export const validationSchema = z.object({
  criteria: z.array(
    z.object({
      key: z.enum(["clarity", "seniority", "descriptions", "narrative", "market_fit"]),
      before: z.number().describe("0 a 10 para o perfil original"),
      after: z.number().describe("0 a 10 para o perfil otimizado"),
      explanation: z.string(),
    }),
  ),
  unsupportedClaims: z
    .array(z.object({ section: z.string(), claim: z.string(), reason: z.string() }))
    .describe("Afirmações do texto otimizado NÃO sustentadas pelo histórico profissional"),
  summary: z.string(),
});
export type ValidationOutput = z.infer<typeof validationSchema>;

/* ---------------------------- Market Researcher --------------------------- */

export const listingsExtractionSchema = z.object({
  listings: z.array(
    z.object({
      url: z.string(),
      company: z.string(),
      title: z.string(),
      country: z.string().nullable(),
      location: z.string().nullable(),
      workModel: z.enum(["onsite", "hybrid", "remote", "unknown"]),
      summary: z.string(),
      requiredRequirements: z.array(z.string()),
      desiredRequirements: z.array(z.string()),
      hardSkills: z.array(z.string()),
      softSkills: z.array(z.string()),
      tools: z.array(z.string()),
      methodologies: z.array(z.string()),
      responsibilities: z.array(z.string()),
      seniority: z.string().nullable(),
      languagesRequired: z.array(z.string()),
      salary: z.string().nullable(),
      publishedAt: z.string().nullable(),
    }),
  ),
});
export type ExtractedListing = z.infer<typeof listingsExtractionSchema>["listings"][number];

/* ---------------------------- SEO Strategist ------------------------------ */

export const keywordClustersSchema = z.object({
  clusters: z.array(
    z.object({
      canonical: z.string().describe("Nome usado pelo mercado/recrutadores"),
      aliases: z.array(z.string()).describe("Variações e sinônimos presentes nas vagas"),
      category: z.enum([
        "hard_skill",
        "soft_skill",
        "tool",
        "methodology",
        "responsibility",
        "language",
      ]),
    }),
  ),
  titleGroups: z.array(
    z.object({
      canonical: z.string(),
      titles: z.array(z.string()).describe("Títulos EXATOS como aparecem nas vagas"),
      rationale: z.string().describe("Por que são equivalentes em responsabilidade"),
    }),
  ),
  countryNotes: z
    .array(z.string())
    .describe("Requisitos específicos do país observados nas vagas"),
});
export type KeywordClustersOutput = z.infer<typeof keywordClustersSchema>;

export const marketComparisonSchema = z.object({
  titleEquivalences: z.array(
    z.object({
      concept: z.string(),
      byMarket: z.array(z.object({ market: z.string(), titles: z.array(z.string()) })),
      rationale: z.string(),
    }),
  ),
  sharedCompetencies: z.array(z.string()),
  marketSpecific: z.array(
    z.object({
      market: z.string(),
      competencies: z.array(z.string()),
      notes: z.string(),
    }),
  ),
  requirementDifferences: z.array(z.string()),
  recommendations: z.array(z.string()),
});
export type MarketComparisonOutput = z.infer<typeof marketComparisonSchema>;

/* ----------------------------- Profile Writer ----------------------------- */

const missingInfo = z
  .array(z.string())
  .describe("Perguntas objetivas ao usuário sobre informações que faltam");

export const headlineSchema = z.object({
  alternatives: z.array(
    z.object({
      text: z.string().describe("Máx. 220 caracteres"),
      focus: z.string().describe("Ângulo de posicionamento"),
      rationale: z.string(),
      keywords: z.array(z.string()),
    }),
  ),
  missingInfo,
});

export const aboutSchema = z.object({
  text: z.string().describe("Máx. 2600 caracteres"),
  rationale: z.string(),
  keywords: z.array(z.string()),
  missingInfo,
});

export const experienceSchema = z.object({
  title: z.string().describe("Cargo como deve aparecer (não inventar cargo)"),
  text: z.string().describe("Descrição, máx. 2000 caracteres"),
  rationale: z.string(),
  keywords: z.array(z.string()),
  missingInfo,
});

export const skillsSchema = z.object({
  groups: z.array(
    z.object({
      category: skillCategory,
      items: z.array(
        z.object({
          name: z.string(),
          status: z.enum(["in_profile", "evidenced", "needs_confirmation"]),
          evidence: z.string(),
        }),
      ),
    }),
  ),
  topFive: z.array(z.string()).describe("Competências para fixar no topo"),
  remove: z.array(z.object({ name: z.string(), reason: z.string() })),
  rationale: z.string(),
});
export type SkillsOutput = z.infer<typeof skillsSchema>;

export const otherSectionsSchema = z.object({
  recommendations: z.array(
    z.object({
      area: z.enum([
        "education",
        "certifications",
        "languages",
        "projects",
        "publications",
        "featured",
        "recommendations",
      ]),
      recommendation: z.string(),
      rationale: z.string(),
    }),
  ),
  rationale: z.string(),
});

export const translationSchema = z.object({
  text: z.string(),
  notes: z.string().describe("Adaptações de convenção de mercado aplicadas"),
});

export { seniority as senioritySchema, proficiency as proficiencySchema };
