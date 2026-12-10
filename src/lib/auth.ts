import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { deleteUserFile } from "@/lib/files/storage";

const https = (host?: string) => (host ? `https://${host}` : undefined);

/** Production uses its stable domain; previews use the branch URL (Vercel system env vars). */
function baseURL() {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return https(process.env.VERCEL_PROJECT_PRODUCTION_URL)!;
  }
  return https(process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL) ?? "http://localhost:3000";
}

const trustedOrigins = [
  process.env.BETTER_AUTH_URL,
  https(process.env.VERCEL_PROJECT_PRODUCTION_URL),
  https(process.env.VERCEL_BRANCH_URL),
  https(process.env.VERCEL_URL),
].filter((o): o is string => Boolean(o));

export const auth = betterAuth({
  appName: "LinkedIn Optimizer",
  baseURL: baseURL(),
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins,
  database: drizzleAdapter(db, {
    provider: "pg",
    usePlural: true,
    schema: {
      users: schema.users,
      sessions: schema.sessions,
      accounts: schema.accounts,
      verifications: schema.verifications,
    },
  }),
  user: {
    deleteUser: {
      enabled: true,
      // Postgres rows go away by cascade; original files live in Blob and are removed here.
      beforeDelete: async (user) => {
        const files = await db
          .select({ url: schema.resumes.blobUrl })
          .from(schema.resumes)
          .where(eq(schema.resumes.userId, user.id));
        await Promise.all(files.map((f) => deleteUserFile(f.url)));
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  rateLimit: { enabled: true, window: 60, max: 30 },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
