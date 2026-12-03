/** npm run db:reset — drops all tables, re-applies migrations and seeds demo data again. */
import { sql } from "drizzle-orm";
import { closeDb, db, runMigrations } from "./client.js";
import { seedIfEmpty } from "./seed.js";

await db.execute(sql`drop schema if exists public cascade`);
await db.execute(sql`drop schema if exists drizzle cascade`);
await db.execute(sql`create schema public`);
await runMigrations();
await seedIfEmpty();
console.log("Database reset and demo data created.");
await closeDb();
