import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: { PGLITE_DIR: "memory://", DATABASE_URL: "", JWT_SECRET: "test-secret", GEMINI_API_KEY: "", AI_SERVICE_URL: "" },
    testTimeout: 30_000,
    hookTimeout: 60_000,
    pool: "forks",
  },
});
