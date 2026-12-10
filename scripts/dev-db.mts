/**
 * Local Postgres for development and tests, without Docker: PGlite (Postgres
 * compiled to WASM) exposed over the Postgres wire protocol.
 *
 *   pnpm db:dev        -> persists to ./.data/pglite on port 54329
 *   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/postgres
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { mkdirSync } from "node:fs";

const port = Number(process.env.PGLITE_PORT ?? 54329);
const dataDir = process.env.PGLITE_DIR ?? "./.data/pglite";
const inMemory = process.argv.includes("--memory");

if (!inMemory) mkdirSync(dataDir, { recursive: true });
const db = await PGlite.create(inMemory ? undefined : dataDir);
const server = new PGLiteSocketServer({
  db,
  port,
  host: "127.0.0.1",
  maxConnections: 50,
});
await server.start();
console.log(
  `PGlite ouvindo em postgresql://postgres:postgres@127.0.0.1:${port}/postgres ${inMemory ? "(memória)" : `(${dataDir})`}`,
);

const shutdown = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
