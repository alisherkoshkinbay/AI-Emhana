/** Entry point: migrate -> seed (first run only) -> listen. */
import { createApp } from "./app.js";
import { config } from "./config.js";
import { dbKind, runMigrations } from "./db/client.js";
import { seedIfEmpty } from "./db/seed.js";
import { getModel } from "./services/triage.js";

await runMigrations();
const seeded = await seedIfEmpty();
getModel(); // train the triage model once at startup (~1 s)

createApp().listen(config.port, () => {
  console.log(`\n  AI Емхана API:  http://localhost:${config.port}/api/health`);
  console.log(`  Database:       ${dbKind === "pglite" ? `PGlite (embedded PostgreSQL) in ${config.pgliteDir}` : "PostgreSQL server"}`);
  console.log(`  AI assistant:   ${config.geminiApiKey ? "Gemini" : "demo mode (no API key)"}`);
  if (seeded) console.log("  Demo data:      created (see README for demo accounts)");
  console.log("");
});
