import { relations, sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* -------------------------------------------------------------------------- */
/*                                Helpers                                     */
/* -------------------------------------------------------------------------- */

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* -------------------------------------------------------------------------- */
/*                         Authentication (Better Auth)                       */
/* -------------------------------------------------------------------------- */

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_id_idx").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

/* -------------------------------------------------------------------------- */
/*                                 Enums                                      */
/* -------------------------------------------------------------------------- */

export const seniorityEnum = pgEnum("seniority", [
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

export const workModelEnum = pgEnum("work_model", [
  "onsite",
  "hybrid",
  "remote",
]);

export const proficiencyEnum = pgEnum("proficiency", [
  "basic",
  "intermediate",
  "advanced",
  "fluent",
  "native",
]);

export const dataSourceEnum = pgEnum("data_source", [
  "manual",
  "resume",
  "interview",
  "linkedin",
]);

export const runStatusEnum = pgEnum("run_status", [
  "queued",
  "running",
  "completed",
  "failed",
]);

export const skillCategoryEnum = pgEnum("skill_category", [
  "technical",
  "leadership",
  "strategic",
  "behavioral",
  "tools",
]);

export const sectionKindEnum = pgEnum("section_kind", [
  "headline",
  "about",
  "experience",
  "skills",
  "other",
]);

export const sectionStatusEnum = pgEnum("section_status", [
  "pending",
  "generating",
  "draft",
  "approved",
  "failed",
]);

export const contentLanguageEnum = pgEnum("content_language", [
  "pt",
  "en",
  "es",
]);

/* -------------------------------------------------------------------------- */
/*                         Professional profile                               */
/* -------------------------------------------------------------------------- */

export const professionalProfiles = pgTable("professional_profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  fullName: text("full_name"),
  country: text("country"),
  city: text("city"),
  currentTitle: text("current_title"),
  summary: text("summary"),
  /** The user's LinkedIn profile: main source of truth for diagnostics and optimization. */
  linkedinUrl: text("linkedin_url"),
  onboardingCompletedAt: timestamp("onboarding_completed_at", {
    withTimezone: true,
  }),
  /** Preferred language for generated content (pt | en | es). */
  defaultContentLanguage: contentLanguageEnum("default_content_language")
    .notNull()
    .default("pt"),
  /** Tone preference for writing. */
  writingTone: text("writing_tone").notNull().default("professional"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const careerObjectives = pgTable("career_objectives", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  targetRoles: text("target_roles").array().notNull().default(sql`'{}'`),
  areas: text("areas").array().notNull().default(sql`'{}'`),
  seniority: seniorityEnum("seniority"),
  countries: text("countries").array().notNull().default(sql`'{}'`),
  workModels: workModelEnum("work_models")
    .array()
    .notNull()
    .default(sql`'{}'`),
  openToRelocation: boolean("open_to_relocation").notNull().default(false),
  salaryMin: integer("salary_min"),
  salaryMax: integer("salary_max"),
  salaryCurrency: text("salary_currency"),
  salaryPeriod: text("salary_period").notNull().default("year"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const workExperiences = pgTable(
  "work_experiences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    company: text("company").notNull(),
    title: text("title").notNull(),
    location: text("location"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    isCurrent: boolean("is_current").notNull().default(false),
    companyContext: text("company_context"),
    responsibilities: text("responsibilities"),
    deliveries: text("deliveries"),
    results: text("results"),
    technologies: text("technologies").array().notNull().default(sql`'{}'`),
    competencies: text("competencies").array().notNull().default(sql`'{}'`),
    peopleLed: integer("people_led"),
    source: dataSourceEnum("source").notNull().default("manual"),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("work_experiences_user_idx").on(t.userId, t.position)],
);

export const education = pgTable(
  "education",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** degree | certification | course */
    kind: text("kind").notNull().default("degree"),
    institution: text("institution").notNull(),
    title: text("title").notNull(),
    field: text("field"),
    startYear: integer("start_year"),
    endYear: integer("end_year"),
    credentialUrl: text("credential_url"),
    source: dataSourceEnum("source").notNull().default("manual"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("education_user_idx").on(t.userId)],
);

export const skills = pgTable(
  "skills",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: skillCategoryEnum("category").notNull().default("technical"),
    source: dataSourceEnum("source").notNull().default("manual"),
    createdAt: createdAt(),
  },
  (t) => [
    index("skills_user_idx").on(t.userId),
    uniqueIndex("skills_user_name_uq").on(t.userId, sql`lower(${t.name})`),
  ],
);

export const languages = pgTable(
  "languages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    language: text("language").notNull(),
    proficiency: proficiencyEnum("proficiency").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("languages_user_lang_uq").on(
      t.userId,
      sql`lower(${t.language})`,
    ),
  ],
);

/** Verified facts about the professional collected through the AI interview
 *  or confirmed by the user. The writer may only use facts from the profile. */
export const careerFacts = pgTable(
  "career_facts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    experienceId: uuid("experience_id").references(() => workExperiences.id, {
      onDelete: "set null",
    }),
    /** achievement | metric | leadership | scope | decision | skill | other */
    kind: text("kind").notNull(),
    statement: text("statement").notNull(),
    source: dataSourceEnum("source").notNull().default("interview"),
    createdAt: createdAt(),
  },
  (t) => [index("career_facts_user_idx").on(t.userId)],
);

export const interviewSessions = pgTable(
  "interview_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** [{ role: "assistant" | "user", content: string, at: string }] */
    messages: jsonb("messages")
      .$type<InterviewMessage[]>()
      .notNull()
      .default([]),
    status: text("status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("interview_sessions_user_idx").on(t.userId)],
);

export type InterviewMessage = {
  role: "assistant" | "user";
  content: string;
  at: string;
};

export const resumes = pgTable(
  "resumes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    /** URL/pathname in Vercel Blob. Null when storage is not configured. */
    blobUrl: text("blob_url"),
    blobPathname: text("blob_pathname"),
    extractedText: text("extracted_text").notNull(),
    /** Structured extraction produced by the Career Profile Analyst. */
    parsed: jsonb("parsed"),
    parseStatus: runStatusEnum("parse_status").notNull().default("queued"),
    parseError: text("parse_error"),
    importedAt: timestamp("imported_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("resumes_user_idx").on(t.userId, t.createdAt)],
);

/* -------------------------------------------------------------------------- */
/*                         LinkedIn & diagnostics                             */
/* -------------------------------------------------------------------------- */

export type LinkedinSnapshot = {
  headline: string;
  about: string;
  experiences: {
    title: string;
    company: string;
    period: string;
    description: string;
  }[];
  skills: string[];
  featured: string[];
  education: string[];
  certifications: string[];
  languages: string[];
  recommendationsCount: number | null;
  hasCustomPhoto: boolean | null;
  hasCustomBanner: boolean | null;
  location: string;
  /** Projects and publications (official export). */
  projects?: string[];
  /** Sections the source cannot contain (e.g. the export has no "featured"); never treated as empty. */
  unavailable?: string[];
};

export const linkedinProfiles = pgTable(
  "linkedin_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    url: text("url"),
    /** pdf | paste | resume | manual */
    source: text("source").notNull(),
    rawText: text("raw_text").notNull(),
    /** Null while the raw content is still being structured by the AI. */
    data: jsonb("data").$type<LinkedinSnapshot>(),
    createdAt: createdAt(),
  },
  (t) => [index("linkedin_profiles_user_idx").on(t.userId, t.createdAt)],
);

export const profileDiagnostics = pgTable(
  "profile_diagnostics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    linkedinProfileId: uuid("linkedin_profile_id")
      .notNull()
      .references(() => linkedinProfiles.id, { onDelete: "cascade" }),
    /** Optional market search used as reference for keyword gaps. */
    jobSearchId: uuid("job_search_id").references(() => jobSearches.id, {
      onDelete: "set null",
    }),
    status: runStatusEnum("status").notNull().default("queued"),
    progress: text("progress"),
    score: integer("score"),
    /** Composition of the score — see lib/scoring/quality.ts */
    scoreBreakdown: jsonb("score_breakdown").$type<ScoreBreakdown>(),
    result: jsonb("result"),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("profile_diagnostics_user_idx").on(t.userId, t.createdAt)],
);

export type ScoreCriterion = {
  key: string;
  label: string;
  weight: number;
  /** 0..100 */
  value: number;
  method: "deterministic" | "ai_rubric";
  explanation: string;
};

export type ScoreBreakdown = {
  total: number;
  criteria: ScoreCriterion[];
  disclaimer: string;
};

/* -------------------------------------------------------------------------- */
/*                         Market intelligence                                */
/* -------------------------------------------------------------------------- */

export const jobSearches = pgTable(
  "job_searches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    country: text("country").notNull(),
    city: text("city"),
    seniority: seniorityEnum("seniority"),
    workModel: workModelEnum("work_model"),
    jobLanguage: text("job_language"),
    sector: text("sector"),
    remoteInternational: boolean("remote_international")
      .notNull()
      .default(false),
    targetCount: integer("target_count").notNull().default(10),
    status: runStatusEnum("status").notNull().default("queued"),
    progress: jsonb("progress").$type<SearchProgress>(),
    listingsCount: integer("listings_count").notNull().default(0),
    discardedCount: integer("discarded_count").notNull().default(0),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("job_searches_user_idx").on(t.userId, t.createdAt)],
);

export type SearchProgress = {
  stage: "searching" | "reading" | "extracting" | "aggregating" | "done";
  searches: number;
  pagesRead: number;
  message: string;
};

export const jobListings = pgTable(
  "job_listings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    searchId: uuid("search_id")
      .notNull()
      .references(() => jobSearches.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    company: text("company").notNull(),
    title: text("title").notNull(),
    country: text("country"),
    location: text("location"),
    workModel: text("work_model"),
    summary: text("summary"),
    requiredRequirements: text("required_requirements")
      .array()
      .notNull()
      .default(sql`'{}'`),
    desiredRequirements: text("desired_requirements")
      .array()
      .notNull()
      .default(sql`'{}'`),
    hardSkills: text("hard_skills").array().notNull().default(sql`'{}'`),
    softSkills: text("soft_skills").array().notNull().default(sql`'{}'`),
    tools: text("tools").array().notNull().default(sql`'{}'`),
    methodologies: text("methodologies")
      .array()
      .notNull()
      .default(sql`'{}'`),
    responsibilities: text("responsibilities")
      .array()
      .notNull()
      .default(sql`'{}'`),
    seniority: text("seniority"),
    languagesRequired: text("languages_required")
      .array()
      .notNull()
      .default(sql`'{}'`),
    salary: text("salary"),
    url: text("url").notNull(),
    sourceDomain: text("source_domain").notNull(),
    publishedAt: text("published_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("job_listings_search_idx").on(t.searchId),
    index("job_listings_user_idx").on(t.userId),
  ],
);

export const marketInsights = pgTable(
  "market_insights",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** keywords (one search) | comparison (several searches) */
    kind: text("kind").notNull(),
    searchId: uuid("search_id").references(() => jobSearches.id, {
      onDelete: "cascade",
    }),
    searchIds: uuid("search_ids").array().notNull().default(sql`'{}'`),
    status: runStatusEnum("status").notNull().default("completed"),
    sampleSize: integer("sample_size").notNull().default(0),
    data: jsonb("data"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [
    index("market_insights_user_idx").on(t.userId, t.createdAt),
    index("market_insights_search_idx").on(t.searchId),
  ],
);

/* -------------------------------------------------------------------------- */
/*                              Optimization                                  */
/* -------------------------------------------------------------------------- */

export const optimizationProjects = pgTable(
  "optimization_projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    diagnosticId: uuid("diagnostic_id").references(
      () => profileDiagnostics.id,
      { onDelete: "set null" },
    ),
    linkedinProfileId: uuid("linkedin_profile_id")
      .notNull()
      .references(() => linkedinProfiles.id, { onDelete: "cascade" }),
    searchIds: uuid("search_ids").array().notNull().default(sql`'{}'`),
    language: contentLanguageEnum("language").notNull().default("pt"),
    status: runStatusEnum("status").notNull().default("queued"),
    error: text("error"),
    validation: jsonb("validation"),
    validationStatus: runStatusEnum("validation_status"),
    validatedAt: timestamp("validated_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("optimization_projects_user_idx").on(t.userId, t.createdAt)],
);

export const optimizedSections = pgTable(
  "optimized_sections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => optimizationProjects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: sectionKindEnum("kind").notNull(),
    /** For experience sections. */
    experienceId: uuid("experience_id").references(() => workExperiences.id, {
      onDelete: "set null",
    }),
    language: contentLanguageEnum("language").notNull(),
    label: text("label").notNull(),
    position: integer("position").notNull().default(0),
    originalText: text("original_text").notNull().default(""),
    /** Current suggested/edited content. */
    content: text("content").notNull().default(""),
    /** Structured AI output (alternatives, recommendations…). */
    details: jsonb("details"),
    rationale: text("rationale"),
    keywords: text("keywords").array().notNull().default(sql`'{}'`),
    /** Questions the AI needs the user to answer to improve this section. */
    missingInfo: text("missing_info").array().notNull().default(sql`'{}'`),
    status: sectionStatusEnum("status").notNull().default("pending"),
    error: text("error"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("optimized_sections_project_idx").on(t.projectId, t.position),
    index("optimized_sections_user_idx").on(t.userId),
  ],
);

export const optimizationVersions = pgTable(
  "optimization_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => optimizedSections.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => optimizationProjects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    rationale: text("rationale"),
    /** ai_generated | ai_regenerated | user_edit | approved */
    event: text("event").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("optimization_versions_section_idx").on(t.sectionId)],
);

/* -------------------------------------------------------------------------- */
/*                             AI usage & cost                                */
/* -------------------------------------------------------------------------- */

export const aiUsage = pgTable(
  "ai_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    flow: text("flow").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    webSearches: integer("web_searches").notNull().default(0),
    costUsd: numeric("cost_usd", { precision: 10, scale: 5 })
      .notNull()
      .default("0"),
    createdAt: createdAt(),
  },
  (t) => [index("ai_usage_user_idx").on(t.userId, t.createdAt)],
);

/* -------------------------------------------------------------------------- */
/*                                Relations                                   */
/* -------------------------------------------------------------------------- */

export const jobSearchesRelations = relations(jobSearches, ({ many }) => ({
  listings: many(jobListings),
}));

export const jobListingsRelations = relations(jobListings, ({ one }) => ({
  search: one(jobSearches, {
    fields: [jobListings.searchId],
    references: [jobSearches.id],
  }),
}));

export const optimizationProjectsRelations = relations(
  optimizationProjects,
  ({ many }) => ({ sections: many(optimizedSections) }),
);

export const optimizedSectionsRelations = relations(
  optimizedSections,
  ({ one, many }) => ({
    project: one(optimizationProjects, {
      fields: [optimizedSections.projectId],
      references: [optimizationProjects.id],
    }),
    versions: many(optimizationVersions),
  }),
);

export const optimizationVersionsRelations = relations(
  optimizationVersions,
  ({ one }) => ({
    section: one(optimizedSections, {
      fields: [optimizationVersions.sectionId],
      references: [optimizedSections.id],
    }),
  }),
);
