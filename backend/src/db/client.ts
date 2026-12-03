/**
 * One Drizzle instance for the whole app.
 *  - DATABASE_URL set   -> real PostgreSQL server (node-postgres pool)  [production, Docker]
 *  - DATABASE_URL empty -> PGlite: the real PostgreSQL engine compiled to WASM, data in ./.pgdata [development]
 * The schema, queries and migrations are identical in both cases.
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "../config.js";
import * as schema from "./schema.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS = path.resolve(here, "../../drizzle");

function create(url: string) {
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 10 });
    const db = drizzlePg(pool, { schema });
    return { db, kind: "postgres" as const, migrate: () => migratePg(db, { migrationsFolder: MIGRATIONS }), close: () => pool.end() };
  }
  // "memory://" is used by tests: a fresh, isolated database in RAM
  const client = new PGlite(config.pgliteDir === "memory://" ? undefined : config.pgliteDir);
  const db = drizzlePglite(client, { schema });
  return { db, kind: "pglite" as const, migrate: () => migratePglite(db, { migrationsFolder: MIGRATIONS }), close: () => client.close() };
}

const handle = create(config.databaseUrl);
// Both drivers expose the same query builder API; type it once.
export const db = handle.db as unknown as ReturnType<typeof drizzlePglite<typeof schema>>;
export const dbKind = handle.kind;
export const runMigrations = handle.migrate;
export const closeDb = handle.close;
