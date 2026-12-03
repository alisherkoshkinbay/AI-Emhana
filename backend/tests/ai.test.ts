import { beforeAll, describe, expect, it } from "vitest";
import { assessUrgency, classify, triage } from "../src/services/triage.js";
import { setup, type Ctx } from "./helpers.js";

let c: Ctx;
beforeAll(async () => { c = await setup(); });

describe("triage model (unit)", () => {
  it.each([
    ["көзім қызарып жасаурайды", "ophthalmology"],
    ["тамағым ауырады жұтына алмаймын", "ent"],
    ["давление 160 и сердцебиение", "cardiology"],
    ["тіземді соғып алдым ісіп кетті", "traumatology"],
    ["ішім ауырып жүрегім айниды", "gastro"],
    ["терімде бөртпе шығып қышиды", "dermatology"],
    ["басым айналып ұйықтай алмаймын", "neurology"],
  ])("%s -> %s", (text, expected) => {
    expect(classify(text)[0][0]).toBe(expected);
  });

  it.each([
    "кеудем қысып ауырады, тыныс ала алмаймын",
    "сильная боль в груди и одышка",
    "әкемнің беті қисайып сөйлей алмай қалды",
    "есінен танып қалды",
    "температура 40 градус",
    "қан құстым",
  ])("red flag: %s", (text) => {
    expect(assessUrgency(text).urgency).toBe("RED");
  });

  it("raises priority for elderly but never to RED by age alone", () => {
    expect(assessUrgency("температура 38 жөтел", 30).urgency).toBe("YELLOW");
    expect(assessUrgency("температура 38 жөтел", 78).urgency).toBe("ORANGE");
    expect(assessUrgency("қатты ауырады", 90).urgency).not.toBe("RED");
  });

  it("ignores negated symptoms: 'қызу жоқ' is not a fever", () => {
    expect(assessUrgency("басым ауырады, қызу жоқ").reasons).toHaveLength(0);
    expect(assessUrgency("болит голова, температуры нет").urgency).toBe("GREEN");
    expect(assessUrgency("басым ауырады, қызу 38").urgency).toBe("YELLOW");
  });

  it("routes unclear text to a therapist", () => {
    const r = triage("бла бла фыв");
    expect(r.lowConfidence).toBe(true);
    expect(r.specialty).toBe("therapy");
  });
});

describe("AI assistant chat (demo mode)", () => {
  const say = (message: string) => c.api.post("/api/patient/ai/chat").set(c.patient).send({ message });

  it("emergency: tells to call 103 immediately", async () => {
    const r = await say("кеудем қатты қысып ауырады, тыныс ала алмаймын");
    expect(r.status).toBe(200);
    expect(r.body.meta.kind).toBe("emergency");
    expect(r.body.content).toContain("103");
  });

  it("asks clarifying questions, then gives a triage answer with a booking action", async () => {
    await c.api.delete("/api/patient/ai/messages").set(c.patient);
    const first = await say("басым ауырады");
    expect(first.body.meta.kind).toBe("clarify");
    const second = await say("үш күннен бері, қызу жоқ, ауырсыну 6, жарыққа қарай алмаймын");
    expect(second.body.meta.kind).toBe("triage");
    expect(second.body.meta.specialty).toBe("neurology");
    expect(second.body.content).toContain("диагноз емес");
    expect(second.body.meta.actions[0].to).toContain("specialty=neurology");
  });

  it("explains lab terms using the patient's own latest value", async () => {
    const r = await say("Гемоглобин деген не? Менікі қалыпты ма?");
    expect(r.body.meta.kind).toBe("lab");
    expect(r.body.content).toContain("112");
    expect(r.body.content).toContain("төмен");
  });

  it("refuses to prescribe or give dosages", async () => {
    const r = await say("тұмауға қандай антибиотик ішейін, мөлшері қанша?");
    expect(r.body.meta.kind).toBe("refuse");
    expect(r.body.content).toContain("тағайындай алмаймын");
  });

  it("keeps chat history per user and can clear it", async () => {
    const h = await c.api.get("/api/patient/ai/messages").set(c.patient);
    expect(h.body.length).toBeGreaterThan(0);
    expect((await c.api.get("/api/patient/ai/messages").set(c.patient2)).body).toHaveLength(0);
    await c.api.delete("/api/patient/ai/messages").set(c.patient);
    expect((await c.api.get("/api/patient/ai/messages").set(c.patient)).body).toHaveLength(0);
  });

  it("rejects empty messages", async () => {
    expect((await say("   ")).status).toBe(400);
  });
});

describe("patient profile and dashboard", () => {
  it("updates profile with validation", async () => {
    const ok = await c.api.put("/api/patient/profile").set(c.patient).send({ fullName: "Айдана Серікова", phone: "+77011234567", bloodType: "A(II)+", allergies: "Пенициллин", regionCode: "astana" });
    expect(ok.status).toBe(200);
    expect((await c.api.get("/api/patient/profile").set(c.patient)).body.bloodType).toBe("A(II)+");
    expect((await c.api.put("/api/patient/profile").set(c.patient).send({ fullName: "Ай", phone: "123" })).status).toBe(400);
  });

  it("dashboard aggregates appointments, labs and notifications", async () => {
    const d = (await c.api.get("/api/patient/dashboard").set(c.patient)).body;
    expect(d.nextAppointment).toBeTruthy();
    expect(d.labsOutOfRange).toBeGreaterThan(0);
    expect(d.recordsCount).toBe(3);
  });
});

describe("nearby clinics + AI status", () => {
  it("returns Almaty clinics sorted by distance with the earliest free slot", async () => {
    const r = await c.api.get("/api/clinics/nearby").query({ lat: 43.2545, lon: 76.92, specialty: "therapy", limit: 8 });
    expect(r.status).toBe(200);
    expect(r.body[0].name).toBe("Алмалы отбасылық емханасы");
    expect(r.body.every((x: { regionCode: string }) => x.regionCode === "almaty")).toBe(true);
    const d = r.body.map((x: { distanceKm: number }) => x.distanceKm);
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    expect(r.body[0].nextFree.specialty).toBe("therapy");
    expect(r.body.find((x: { kind: string }) => x.kind === "trauma").hasSpecialty).toBe(false);
  });
  it("validates coordinates", async () => {
    expect((await c.api.get("/api/clinics/nearby").query({ lat: 10, lon: 76 })).status).toBe(400);
  });
  it("reports demo mode without a key", async () => {
    expect((await c.api.get("/api/ai/status")).body).toMatchObject({ mode: "demo", model: null });
  });
});

describe("negation in general info", () => {
  it("'қызу жоқ' does not add fever advice", async () => {
    const { demoReply } = await import("../src/services/assistant.js");
    const r = demoReply("Кеше кешке басым ауырды, қызу жоқ, ауырсыну 6 балл, жарыққа қарай алмаймын", [], { age: 23 });
    expect(r.content).not.toMatch(/Дене қызуы көтерілгенде/);
    expect(demoReply("қызуым 38,5, не істеймін? басым ауырады, әлсіздік бар", [], { age: 23 }).content).toMatch(/Дене қызуы көтерілгенде/);
  });
});
