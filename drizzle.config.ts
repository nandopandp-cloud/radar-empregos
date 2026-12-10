import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: [".env.local", ".env"] });

/**
 * Migrations use the DIRECT (unpooled) Neon connection when available.
 * Neon's pgbouncer (pooled) endpoint does not support every statement used
 * by migrations, so keep DATABASE_URL_UNPOOLED set in each environment.
 */
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL_UNPOOLED (ou DATABASE_URL) não definida");

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
  casing: "snake_case",
  strict: true,
  verbose: true,
});
