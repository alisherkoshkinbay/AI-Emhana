/** npm run db:migrate — applies SQL migrations from ./drizzle */
import { closeDb, dbKind, runMigrations } from "./client.js";

await runMigrations();
console.log(`Migrations applied (${dbKind}).`);
await closeDb();
