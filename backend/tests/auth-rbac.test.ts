import { beforeAll, describe, expect, it } from "vitest";
import { setup, type Ctx } from "./helpers.js";

let c: Ctx;
beforeAll(async () => { c = await setup(); });

describe("auth", () => {
  it("registers a patient, logs in, returns /me", async () => {
    const r = await c.api.post("/api/auth/register").send({ fullName: "  Жаңа   Пациент ", email: "New@Mail.KZ", password: "Qwerty123", birthDate: "1999-05-01" });
    expect(r.status).toBe(201);
    expect(r.body.user.role).toBe("PATIENT");
    expect(r.body.user.patientId).toBeTypeOf("number");
    const login = await c.api.post("/api/auth/login").send({ email: "new@mail.kz", password: "Qwerty123" });
    expect(login.status).toBe(200);
    const me = await c.api.get("/api/auth/me").set({ Authorization: `Bearer ${login.body.token}` });
    expect(me.body.email).toBe("new@mail.kz");
  });

  it("rejects weak password, bad email and duplicates", async () => {
    expect((await c.api.post("/api/auth/register").send({ fullName: "Аты Жөні", email: "x@t.kz", password: "onlyletters" })).status).toBe(400);
    expect((await c.api.post("/api/auth/register").send({ fullName: "Аты Жөні", email: "not-an-email", password: "Secret123" })).status).toBe(400);
    expect((await c.api.post("/api/auth/register").send({ fullName: "Аты Жөні", email: "patient@emhana.kz", password: "Secret123" })).status).toBe(409);
  });

  it("gives the same message for unknown email and wrong password", async () => {
    const a = await c.api.post("/api/auth/login").send({ email: "patient@emhana.kz", password: "wrong123" });
    const b = await c.api.post("/api/auth/login").send({ email: "nobody@emhana.kz", password: "wrong123" });
    expect(a.status).toBe(401);
    expect(a.body.error).toBe(b.body.error);
  });

  it("rejects missing and forged tokens", async () => {
    expect((await c.api.get("/api/patient/profile")).status).toBe(401);
    expect((await c.api.get("/api/patient/profile").set({ Authorization: "Bearer abc.def.ghi" })).status).toBe(401);
  });

  it("stores passwords hashed, never in plain text", async () => {
    const { db } = await import("../src/db/client.js");
    const { users } = await import("../src/db/schema.js");
    const rows = await db.select().from(users);
    expect(rows.every((u) => u.passwordHash.startsWith("$2"))).toBe(true);
    expect(rows.some((u) => u.passwordHash.includes("Patient123"))).toBe(false);
  });
});

describe("role-based access", () => {
  it("each role only reaches its own area", async () => {
    expect((await c.api.get("/api/admin/stats").set(c.patient)).status).toBe(403);
    expect((await c.api.get("/api/doctor/dashboard").set(c.patient)).status).toBe(403);
    expect((await c.api.get("/api/patient/profile").set(c.doctor)).status).toBe(403);
    expect((await c.api.get("/api/admin/users").set(c.doctor)).status).toBe(403);
    expect((await c.api.get("/api/admin/stats").set(c.admin)).status).toBe(200);
  });

  it("a patient cannot touch someone else's appointment (404, existence hidden)", async () => {
    const mine = await c.api.get("/api/patient/appointments").set(c.patient);
    const upcoming = mine.body.find((a: { status: string }) => a.status === "CONFIRMED");
    expect(upcoming).toBeTruthy();
    const r = await c.api.post(`/api/patient/appointments/${upcoming.id}/cancel`).set(c.patient2).send({});
    expect(r.status).toBe(404);
  });

  it("a doctor sees only patients who have appointments with them", async () => {
    const list = await c.api.get("/api/doctor/patients").set(c.doctor);
    expect(list.status).toBe(200);
    expect(list.body.length).toBeGreaterThan(0);
    const allPatients = await c.api.get("/api/admin/users?role=PATIENT").set(c.admin);
    const myIds = new Set(list.body.map((p: { id: number }) => p.id));
    const stranger = allPatients.body.find((u: { patientId: number }) => u.patientId && !myIds.has(u.patientId));
    expect(stranger).toBeTruthy();
    expect((await c.api.get(`/api/doctor/patients/${stranger.patientId}`).set(c.doctor)).status).toBe(404);
  });

  it("blocked accounts cannot log in", async () => {
    const u = (await c.api.get("/api/admin/users?q=p2@emhana.kz").set(c.admin)).body[0];
    expect((await c.api.patch(`/api/admin/users/${u.id}`).set(c.admin).send({ isActive: false })).status).toBe(200);
    const r = await c.api.post("/api/auth/login").send({ email: "p2@emhana.kz", password: "Patient123" });
    expect(r.status).toBe(401);
  });

  it("unknown API routes return JSON 404", async () => {
    const r = await c.api.get("/api/nope");
    expect(r.status).toBe(404);
    expect(r.body.error).toBeTruthy();
  });
});
