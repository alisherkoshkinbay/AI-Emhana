/** Express application (no listen() here, so tests can import it). */
import "./lib/zod-kk.js";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { config } from "./config.js";
import { db, dbKind } from "./db/client.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { adminRouter } from "./routes/admin.js";
import { authRouter } from "./routes/auth.js";
import { catalogRouter } from "./routes/catalog.js";
import { labRouter } from "./routes/lab.js";
import { llmStatus } from "./services/llm.js";
import { pythonStatus, warm } from "./services/ml-client.js";
import { doctorRouter } from "./routes/doctor.js";
import { notificationsRouter } from "./routes/notifications.js";
import { patientRouter } from "./routes/patient.js";

export function createApp() {
  const app = express();
  app.use(helmet({ contentSecurityPolicy: false }));   // CSP off: the SPA loads map tiles from CARTO/OSM
  app.use(cors({ origin: config.corsOrigin }));
  app.use(["/api/lab/import", "/api/admin/import"], express.json({ limit: "3mb" }));   // CSV uploads
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", async (_req, res) => {
    await db.execute(sql`select 1`);
    res.json({ status: "ok", database: dbKind, ai: config.geminiApiKey ? "gemini" : "demo" });
  });
  app.get("/api/ai/status", async (_req, res) => { await warm([]); res.json({ ...llmStatus(), python: pythonStatus() }); });
  app.use("/api/auth", authRouter);
  app.use("/api", catalogRouter);
  app.use("/api/patient", patientRouter);
  app.use("/api/doctor", doctorRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/lab", labRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api", notFoundHandler);

  // Production: serve the built React app from the same origin
  const dist = path.resolve(config.frontendDist);
  if (fs.existsSync(path.join(dist, "index.html"))) {
    app.use(express.static(dist));
    app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
  }

  app.use(errorHandler);
  return app;
}
