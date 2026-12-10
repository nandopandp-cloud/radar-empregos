import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * Neon (pooled connection string) in Preview/Production, PGlite socket server
 * locally (see scripts/dev-db.mts). One pool per server instance; on Vercel
 * Fluid compute `attachDatabasePool` closes idle clients before the instance
 * is suspended.
 */
const globalForDb = globalThis as unknown as { __pgPool?: Pool };

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL não configurada. Defina a conexão pooled do Neon (ou rode `pnpm db:dev` localmente).",
    );
  }
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const pool = new Pool({
    connectionString,
    max: isLocal ? 5 : 10,
    idleTimeoutMillis: 5_000,
    ssl: isLocal ? undefined : { rejectUnauthorized: true },
  });
  attachDatabasePool(pool);
  return pool;
}

export const pool = globalForDb.__pgPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.__pgPool = pool;

export const db = drizzle(pool, { schema, casing: "snake_case" });
export type Database = typeof db;
export { schema };
