import { beforeAll, describe, expect, it } from "vitest";
import { setup, type Ctx } from "./helpers.js";

let c: Ctx;
beforeAll(async () => { c = await setup(); });

describe("doctor cabinet", () => {
  it("dashboard shows today's schedule", async () => {
    const r = await c.api.get("/api/doctor/dashboard").set(c.doctor);
    expect(r.status).toBe(200);
    expect(r.body.today.length).toBe(8);
    expect(r.body.week).toHaveLength(7);
  });

  it("writes a record + lab result; the patient sees them and gets notified", async () => {
    const today = (await c.api.get("/api/doctor/dashboard").set(c.doctor)).body.today;
    const appt = today.find((a: { status: string }) => a.status === "BOOKED" || a.status === "CONFIRMED");
    const pid = appt.patient.id;
    const rec = await c.api.post(`/api/doctor/patients/${pid}/records`).set(c.doctor).send({
      appointmentId: appt.id, complaints: "Жөтел", diagnosis: "ЖРВИ", conclusion: "Демалыс, көп сұйықтық", prescription: "Дәрігер ұсынысы бойынша",
    });
    expect(rec.status).toBe(201);
    const lab = await c.api.post(`/api/doctor/patients/${pid}/labs`).set(c.doctor).send({ testCode: "HGB", value: 101 });
    expect(lab.status).toBe(201);
    expect(lab.body.status).toBe("LOW");

    const profile = await c.api.get(`/api/doctor/patients/${pid}`).set(c.doctor);
    expect(profile.body.records[0].diagnosis).toBe("ЖРВИ");
    expect(profile.body.appointments.find((a: { id: number }) => a.id === appt.id).status).toBe("COMPLETED");

    const users = (await c.api.get("/api/admin/users?role=PATIENT").set(c.admin)).body;
    const u = users.find((x: { patientId: number }) => x.patientId === pid);
    const h = await c.login(u.email, "Patient123");
    expect((await c.api.get("/api/patient/records").set(h)).body[0].diagnosis).toBe("ЖРВИ");
    expect((await c.api.get("/api/patient/labs").set(h)).body[0].value).toBe(101);
    const n = (await c.api.get("/api/notifications").set(h)).body.items.map((x: { type: string }) => x.type);
    expect(n).toEqual(expect.arrayContaining(["record", "lab"]));
  });

  it("validates records and lab codes", async () => {
    const pid = (await c.api.get("/api/doctor/patients").set(c.doctor)).body[0].id;
    expect((await c.api.post(`/api/doctor/patients/${pid}/records`).set(c.doctor).send({ diagnosis: "" })).status).toBe(400);
    expect((await c.api.post(`/api/doctor/patients/${pid}/labs`).set(c.doctor).send({ testCode: "XYZ", value: 1 })).status).toBe(400);
  });

  it("enforces the status flow and ownership", async () => {
    const today = (await c.api.get("/api/doctor/dashboard").set(c.doctor)).body.today;
    const done = today.find((a: { status: string }) => a.status === "COMPLETED");
    expect((await c.api.patch(`/api/doctor/appointments/${done.id}/status`).set(c.doctor).send({ status: "CONFIRMED" })).status).toBe(400);
    const open = today.find((a: { status: string }) => a.status === "BOOKED" || a.status === "CONFIRMED");
    expect((await c.api.patch(`/api/doctor/appointments/${open.id}/status`).set(c.doctor2).send({ status: "NO_SHOW" })).status).toBe(404);
    expect((await c.api.patch(`/api/doctor/appointments/${open.id}/status`).set(c.doctor).send({ status: "NO_SHOW" })).status).toBe(200);
  });

  it("searches own patients by name", async () => {
    const all = (await c.api.get("/api/doctor/patients").set(c.doctor)).body;
    const name = all[0].fullName.split(" ")[0];
    const found = (await c.api.get(`/api/doctor/patients?q=${encodeURIComponent(name)}`).set(c.doctor)).body;
    expect(found.every((p: { fullName: string }) => p.fullName.includes(name))).toBe(true);
  });
});

describe("admin panel", () => {
  it("creates a doctor who can log in and appears in search", async () => {
    const r = await c.api.post("/api/admin/doctors").set(c.admin).send({
      fullName: "Жаңа Кардиолог", email: "cardio@emhana.kz", password: "Secret123", specialty: "cardiology", clinicId: 1, room: "210",
    });
    expect(r.status).toBe(201);
    const h = await c.login("cardio@emhana.kz", "Secret123");
    expect((await c.api.get("/api/auth/me").set(h)).body.role).toBe("DOCTOR");
    expect((await c.api.get("/api/doctors?q=Жаңа Кардиолог")).body).toHaveLength(1);
    expect((await c.api.post("/api/admin/doctors").set(c.admin).send({ fullName: "X Y Z", email: "cardio@emhana.kz", password: "Secret123", specialty: "cardiology", clinicId: 1, room: "1" })).status).toBe(409);
  });

  it("creates a patient", async () => {
    const r = await c.api.post("/api/admin/patients").set(c.admin).send({ fullName: "Тест Пациент", email: "tp@emhana.kz", password: "Secret123", gender: "male" });
    expect(r.status).toBe(201);
    expect((await c.api.get("/api/admin/users?q=tp@emhana.kz&role=PATIENT").set(c.admin)).body).toHaveLength(1);
  });

  it("filters accounts by role and active flag", async () => {
    const docs = (await c.api.get("/api/admin/users?role=DOCTOR").set(c.admin)).body;
    expect(docs.length).toBeGreaterThanOrEqual(26);
    expect(docs.every((u: { role: string }) => u.role === "DOCTOR")).toBe(true);
  });

  it("deleting a doctor with medical records deactivates instead", async () => {
    const u = (await c.api.get("/api/admin/users?q=doctor@emhana.kz").set(c.admin)).body[0];
    const r = await c.api.delete(`/api/admin/users/${u.id}`).set(c.admin);
    expect(r.body.deactivated).toBe(true);
    const fresh = (await c.api.get("/api/admin/users?q=tp@emhana.kz").set(c.admin)).body[0];
    expect((await c.api.delete(`/api/admin/users/${fresh.id}`).set(c.admin)).body.deleted).toBe(true);
  });

  it("admin cannot block or delete itself", async () => {
    const me = (await c.api.get("/api/auth/me").set(c.admin)).body;
    expect((await c.api.patch(`/api/admin/users/${me.id}`).set(c.admin).send({ isActive: false })).status).toBe(400);
    expect((await c.api.delete(`/api/admin/users/${me.id}`).set(c.admin)).status).toBe(400);
  });

  it("monitors and filters appointments, returns statistics", async () => {
    const all = (await c.api.get("/api/admin/appointments?status=COMPLETED").set(c.admin)).body;
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((a: { status: string }) => a.status === "COMPLETED")).toBe(true);
    const day = (await c.api.get("/api/admin/appointments?date=2026-12-01").set(c.admin)).body;
    expect(day.every((a: { startAt: string }) => a.startAt.startsWith("2026-12-01"))).toBe(true);
    const s = (await c.api.get("/api/admin/stats").set(c.admin)).body;
    expect(s.totals.patients).toBeGreaterThan(40);
    expect(s.byDay).toHaveLength(30);
    expect(s.bySpecialty).toHaveLength(8);
  });
});
