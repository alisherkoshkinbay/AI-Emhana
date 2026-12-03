/** All configuration comes from environment variables (.env). Secrets are never hard-coded. */
import "dotenv/config";

function required(name: string, fallbackForDev?: string): string {
  const v = process.env[name];
  if (v) return v;
  if (process.env.NODE_ENV === "production") throw new Error(`Missing env variable ${name}`);
  return fallbackForDev ?? "";
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  // Empty DATABASE_URL -> embedded PostgreSQL (PGlite) stored in ./.pgdata — zero install for development.
  databaseUrl: process.env.DATABASE_URL ?? "",
  pgliteDir: process.env.PGLITE_DIR ?? "./.pgdata",
  jwtSecret: required("JWT_SECRET", "dev-only-secret-change-me"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "12h",
  corsOrigin: (process.env.CORS_ORIGIN ?? "http://localhost:5173").split(","),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  // Python AI service (ai-service/). Empty string disables it.
  aiServiceUrl: process.env.AI_SERVICE_URL ?? "http://127.0.0.1:8001",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-3.5-flash",
  frontendDist: process.env.FRONTEND_DIST ?? "../frontend/dist",
};
