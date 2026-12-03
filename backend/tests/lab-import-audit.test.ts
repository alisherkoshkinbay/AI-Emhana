import { beforeAll, describe, expect, it } from "vitest";
import { parseCsv, parseCsvDate } from "../src/lib/csv.js";
import { setup, type Ctx } from "./helpers.js";

let c: Ctx;
beforeAll(async () => { c = await setup(); });

describe("CSV parser", () => {
  it("handles ; delimiter, quotes, BOM, comma decimals, empty lines", () => {
    const { headers, rows } = parseCsv('﻿Patient Email;Test-Code;Value;Note\r\na@b.kz;HGB;112,5;"аш қарынға; таңертең"\r\n\r\nc@d.kz;GLU;5.1;"ол ""жақсы"""\n');
    expect(headers).toEqual(["patient_email", "test_code", "value", "note"]);
    expect(rows).toHaveLength(2);
    expect(rows[0].data).toMatchObject({ value: "112,5", note: "аш қарынға; таңертең" });
    expect(rows[1]).toMatchObject({ line: 4, data: { note: 'ол "жақсы"' } });
  });
  it("parses Excel dates", () => {
    expect(parseCsvDate("01.12.2026 09:30")?.getHours()).toBe(9);
    expect(parseCsvDate("2026-11-30")?.getDate()).toBe(30);
    expect(parseCsvDate("30/11/2026")).toBeNull();
  });
});

describe("laboratory (role LAB)", () => {
  it("is closed for other roles and lab cannot open doctor/admin APIs", async () => {
    expect((await c.api.get("/api/lab/tests").set(c.patient)).status).toBe(403);
    expect((await c.api.get("/api/lab/tests").set(c.doctor)).status).toBe(403);
    expect((await c.api.get("/api/admin/stats").set(c.lab)).status).toBe(403);
    expect((await c.api.get("/api/doctor/patients").set(c.lab)).status).toBe(403);
  });
  it("patient search needs 3+ chars and returns minimal, masked data", async () => {
    expect((await c.api.get("/api/lab/patients?q=Ай").set(c.lab)).status).toBe(400);
    const r = await c.api.get("/api/lab/patients").query({ q: "patient@emhana.kz" }).set(c.lab);
    expect(r.status).toBe(200);
    expect(r.body[0]).toMatchObject({ fullName: "Айдана Серікова" });
    expect(r.body[0].phone).toMatch(/\*\*\*\*/);
    expect(r.body[0]).not.toHaveProperty("allergies");
  });
  it("enters results: status computed on server, patient notified, audit written", async () => {
    const [p] = (await c.api.get("/api/lab/patients").query({ q: "patient@emhana.kz" }).set(c.lab)).body;
    const r = await c.api.post("/api/lab/results").set(c.lab).send({ patientId: p.id, results: [{ testCode: "GLU", value: 7.2 }, { testCode: "WBC", value: 6 }] });
    expect(r.status).toBe(201);
    expect(r.body.map((x: { status: string }) => x.status)).toEqual(["HIGH", "NORMAL"]);
    const n = await c.api.get("/api/notifications").set(c.patient);
    expect(n.body.items?.[0]?.title ?? n.body[0]?.title).toBe("Талдау нәтижелері дайын");
    const log = await c.api.get("/api/patient/access-log").set(c.patient);
    expect(log.body[0]).toMatchObject({ actorName: "Гүлнұр Әбдіқадыр", action: "ADD_LAB" });
    expect((await c.api.post("/api/lab/results").set(c.lab).send({ patientId: p.id, results: [] })).status).toBe(400);
  });
  it("CSV import: dry run shows errors, nothing saved; valid file saved all-or-nothing", async () => {
    const bad = "patient_email;test_code;value;taken_at\npatient@emhana.kz;HGB;118,5;01.12.2026 08:30\nnobody@x.kz;HGB;120;\np1@emhana.kz;XYZ;abc;";
    const dry = await c.api.post("/api/lab/import").set(c.lab).send({ csv: bad, dryRun: true });
    expect(dry.status).toBe(200);
    expect(dry.body).toMatchObject({ total: 3, valid: 1, saved: 0 });
    expect(dry.body.errors.map((e: { line: number }) => e.line)).toEqual([3, 4]);
    expect(dry.body.errors[1].message).toMatch(/белгісіз талдау коды.*мән сан емес/);
    const before = (await c.api.get("/api/patient/labs").set(c.patient)).body.length;
    expect((await c.api.post("/api/lab/import").set(c.lab).send({ csv: bad })).status).toBe(400);
    expect((await c.api.get("/api/patient/labs").set(c.patient)).body.length).toBe(before);

    const good = "patient_email,test_code,value\npatient@emhana.kz,HGB,118.5\npatient@emhana.kz,CRP,12\np1@emhana.kz,GLU,4.8";
    const ok = await c.api.post("/api/lab/import").set(c.lab).send({ csv: good });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ saved: 3, patients: 2 });
    expect((await c.api.get("/api/patient/labs").set(c.patient)).body.length).toBe(before + 2);
    expect((await c.api.post("/api/lab/import").set(c.lab).send({ csv: "name,value\nx,1" })).status).toBe(400);
  });
  it("dashboard shows what this lab worker entered", async () => {
    const r = await c.api.get("/api/lab/dashboard").set(c.lab);
    expect(r.body.recent.length).toBeGreaterThanOrEqual(5);
    expect(r.body.recent[0].source).toBe("import");
  });
});

describe("admin bulk import + audit", () => {
  it("imports doctors from CSV with temporary passwords that work", async () => {
    const csv = "full_name;email;phone;specialty;clinic;room;experience\nТест Дәрігер;new.doc@emhana.kz;8 701 123 45 67;Терапевт;Алмалы отбасылық емханасы;115;7\nЕкінші Дәрігер;doc.two@emhana.kz;;ent;1;9;";
    const dry = await c.api.post("/api/admin/import").set(c.admin).send({ kind: "doctors", csv, dryRun: true });
    expect(dry.body).toMatchObject({ valid: 2, errors: [] });
    const r = await c.api.post("/api/admin/import").set(c.admin).send({ kind: "doctors", csv });
    expect(r.status).toBe(201);
    expect(r.body.accounts).toHaveLength(2);
    await c.login("new.doc@emhana.kz", r.body.accounts[0].tempPassword);   // the generated password works
    const docs = await c.api.get("/api/doctors").query({ q: "Тест Дәрігер" });
    expect(docs.body[0]).toMatchObject({ specialty: "therapy", room: "115" });
  });
  it("rejects duplicates and bad rows, saves nothing", async () => {
    const csv = "full_name,email,birth_date,gender\nАйдана Қайталау,patient@emhana.kz,2000-01-01,әйел\nЖаңа Пациент,new.p@emhana.kz,32.13.2000,x\nЖаңа Пациент,new.p@emhana.kz,,";
    const r = await c.api.post("/api/admin/import").set(c.admin).send({ kind: "patients", csv });
    expect(r.status).toBe(400);
    expect(r.body.errors).toHaveLength(3);
    expect((await c.api.get("/api/admin/users").query({ q: "Жаңа Пациент" }).set(c.admin)).body).toHaveLength(0);
    expect((await c.api.post("/api/admin/import").set(c.doctor).send({ kind: "patients", csv })).status).toBe(403);
  });
  it("doctor opening a card is logged; admin sees the audit log, others cannot", async () => {
    const pts = await c.api.get("/api/doctor/patients").set(c.doctor);
    await c.api.get(`/api/doctor/patients/${pts.body[0].id}`).set(c.doctor);
    const r = await c.api.get("/api/admin/audit").query({ action: "VIEW_CARD" }).set(c.admin);
    expect(r.status).toBe(200);
    expect(r.body[0]).toMatchObject({ actorName: "Айгерім Сейтқалиева", actionName: "Медициналық картаны ашты" });
    expect((await c.api.get("/api/admin/audit").set(c.doctor)).status).toBe(403);
    expect((await c.api.get("/api/admin/audit").query({ action: "IMPORT_USERS" }).set(c.admin)).body.length).toBe(1);
  });
});
