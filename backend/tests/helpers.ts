/** Each test FILE gets its own in-memory PostgreSQL (PGlite) with demo data and a frozen clock. */
import request from "supertest";
import { freezeTime } from "../src/lib/time.js";

// Tuesday 1 December 2026, 10:00 — inside working hours
export const NOW = new Date(2026, 11, 1, 10, 0);

export async function setup() {
  freezeTime(NOW);
  const { runMigrations } = await import("../src/db/client.js");
  const { seedIfEmpty } = await import("../src/db/seed.js");
  const { createApp } = await import("../src/app.js");
  await runMigrations();
  await seedIfEmpty();
  const app = createApp();
  const api = request(app);
  const login = async (email: string, password: string) => {
    const r = await api.post("/api/auth/login").send({ email, password });
    if (r.status !== 200) throw new Error(`login failed for ${email}: ${r.status} ${JSON.stringify(r.body)}`);
    return { Authorization: `Bearer ${r.body.token}` };
  };
  return {
    api,
    login,
    patient: await login("patient@emhana.kz", "Patient123"),
    patient2: await login("p1@emhana.kz", "Patient123"),
    doctor: await login("doctor@emhana.kz", "Doctor123"),
    doctor2: await login("doctor2@emhana.kz", "Doctor123"),
    admin: await login("admin@emhana.kz", "Admin123"),
    lab: await login("lab@emhana.kz", "Lab12345"),
  };
}
export type Ctx = Awaited<ReturnType<typeof setup>>;
