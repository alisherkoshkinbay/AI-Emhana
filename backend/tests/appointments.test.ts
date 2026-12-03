import { beforeAll, describe, expect, it } from "vitest";
import { setup, type Ctx } from "./helpers.js";

let c: Ctx;
beforeAll(async () => { c = await setup(); });

const DOCTOR = 6;                       // Ерлан Жұмабаев, therapist, free schedule
const SLOT = "2026-12-03T10:00";        // Thursday
const book = (h: Record<string, string>, startAt = SLOT, extra: object = {}) =>
  c.api.post("/api/patient/appointments").set(h).send({ doctorId: DOCTOR, startAt, ...extra });

describe("slots and booking", () => {
  it("lists free slots without lunch break; a booked slot disappears", async () => {
    const before = (await c.api.get(`/api/doctors/${DOCTOR}/slots?date=2026-12-03`)).body.slots as string[];
    expect(before).toContain("2026-12-03T10:00:00");
    expect(before.some((s) => s.includes("T13:"))).toBe(false);
    const r = await book(c.patient);
    expect(r.status).toBe(201);
    expect(r.body.doctor.fullName).toBe("Ерлан Жұмабаев");
    const after = (await c.api.get(`/api/doctors/${DOCTOR}/slots?date=2026-12-03`)).body.slots as string[];
    expect(after).not.toContain("2026-12-03T10:00:00");
  });

  it("prevents double booking of the same slot (database unique index)", async () => {
    const r = await book(c.patient2);
    expect(r.status).toBe(409);
  });

  it("a patient cannot be in two rooms at once", async () => {
    const r = await c.api.post("/api/patient/appointments").set(c.patient).send({ doctorId: 7, startAt: SLOT });
    expect(r.status).toBe(409);
  });

  it("validates time: past, off-grid, lunch, Sunday, too far, unknown doctor", async () => {
    expect((await book(c.patient2, "2026-11-30T10:00")).status).toBe(400);
    expect((await book(c.patient2, "2026-12-03T10:07")).status).toBe(400);
    expect((await book(c.patient2, "2026-12-03T13:00")).status).toBe(400);
    expect((await book(c.patient2, "2026-12-06T10:00")).status).toBe(400);
    expect((await book(c.patient2, "2027-02-01T10:00")).status).toBe(400);
    expect((await c.api.post("/api/patient/appointments").set(c.patient2).send({ doctorId: 9999, startAt: SLOT })).status).toBe(404);
  });

  it("refuses online booking for emergencies", async () => {
    const r = await book(c.patient2, "2026-12-03T11:00", { urgency: "RED" });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain("103");
  });

  it("reschedules and cancels; cancellation frees the slot for others", async () => {
    const mine = (await c.api.get("/api/patient/appointments").set(c.patient)).body;
    const a = mine.find((x: { startAt: string }) => x.startAt === "2026-12-03T10:00:00");
    const moved = await c.api.patch(`/api/patient/appointments/${a.id}`).set(c.patient).send({ startAt: "2026-12-03T10:40" });
    expect(moved.status).toBe(200);
    expect(moved.body.startAt).toBe("2026-12-03T10:40:00");
    expect((await book(c.patient2, "2026-12-03T10:00")).status).toBe(201);   // old slot is free again
    expect((await c.api.post(`/api/patient/appointments/${a.id}/cancel`).set(c.patient).send({ reason: "Жоспар өзгерді" })).status).toBe(200);
    expect((await c.api.post(`/api/patient/appointments/${a.id}/cancel`).set(c.patient).send({})).status).toBe(400);
    expect((await book(c.patient2, "2026-12-03T10:40")).status).toBe(201);
  });

  it("booking creates notifications for patient and doctor", async () => {
    const n = await c.api.get("/api/notifications").set(c.patient2);
    expect(n.body.items.some((x: { title: string }) => x.title === "Қабылдауға жазылдыңыз")).toBe(true);
    expect((await c.api.post("/api/notifications/read-all").set(c.patient2)).status).toBe(200);
    expect((await c.api.get("/api/notifications").set(c.patient2)).body.unread).toBe(0);
  });
});

describe("doctor search and triage", () => {
  it("filters doctors by specialty, region and name", async () => {
    const ent = (await c.api.get("/api/doctors?specialty=ent")).body;
    expect(ent.length).toBeGreaterThan(0);
    expect(ent.every((d: { specialty: string }) => d.specialty === "ent")).toBe(true);
    const almaty = (await c.api.get("/api/doctors?region=almaty")).body;
    expect(almaty.every((d: { clinic: { regionCode: string } }) => d.clinic.regionCode === "almaty")).toBe(true);
    const byName = (await c.api.get("/api/doctors?q=Сейтқалиева")).body;
    expect(byName).toHaveLength(1);
    expect((await c.api.get("/api/doctors?specialty=hacker")).status).toBe(400);
  });

  it("public triage compares clinics: earliest beats nearest when nearest is full", async () => {
    const r = await c.api.post("/api/triage").send({ symptoms: "құлағым ауырады, естімей қалдым", regionCode: "astana" });
    expect(r.status).toBe(200);
    expect(r.body.specialty).toBe("ent");
    expect(r.body.route).toBe("book");
    expect(r.body.earliestId).not.toBe(r.body.nearestId);
    expect(r.body.daysSaved).toBeGreaterThanOrEqual(4);
  });

  it("emergency triage routes to 103 and offers no booking", async () => {
    const r = await c.api.post("/api/triage").send({ symptoms: "кеудем қатты қысып ауырады, тыныс ала алмаймын" });
    expect(r.body.urgency).toBe("RED");
    expect(r.body.route).toBe("call_103");
    expect(r.body.options).toHaveLength(0);
  });

  it("validates triage input", async () => {
    expect((await c.api.post("/api/triage").send({ symptoms: "12345" })).status).toBe(400);
    expect((await c.api.post("/api/triage").send({ symptoms: "басым ауырады", lat: 10, lon: 10 })).status).toBe(400);
  });
});
