/**
 * Laboratory workspace (role LAB).
 * The lab finds the patient, enters results one by one or uploads a CSV export from its lab system (LIS).
 * Reference ranges and status are computed on the server; every patient gets one notification per batch.
 */
import { Router } from "express";
import { and, desc, eq, gte, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client.js";
import { labResults, patients, users } from "../db/schema.js";
import { parseCsv, parseCsvDate, parseNumber } from "../lib/csv.js";
import { badRequest, notFound } from "../lib/errors.js";
import { LAB_TESTS, labStatus } from "../lib/catalog.js";
import { localIso, now, parseLocal, startOfDay } from "../lib/time.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { audit } from "../services/audit.js";
import { notify } from "../services/notify.js";

export const labRouter = Router();
labRouter.use(requireAuth, requireRole("LAB"));

const maskPhone = (p: string | null) => (p ? p.replace(/^(\+7\d{3})\d{4}(\d{3})$/, "$1****$2") : null);

labRouter.get("/tests", (_req, res) => {
  res.json(Object.entries(LAB_TESTS).map(([code, t]) => ({ code, name: t.name, unit: t.unit, min: t.min, max: t.max })));
});

/** Find a patient. At least 3 characters — the lab cannot list the whole patient base. Minimal data only. */
labRouter.get("/patients", async (req, res) => {
  const q = z.string().trim().min(3, "кемінде 3 таңба енгізіңіз").max(60).parse(req.query.q ?? "");
  const rows = await db.select({ p: patients, u: users }).from(patients).innerJoin(users, eq(patients.userId, users.id))
    .where(and(eq(users.isActive, true), or(ilike(users.fullName, `%${q}%`), eq(users.email, q.toLowerCase()), ilike(users.phone, `%${q}%`))))
    .limit(10);
  res.json(rows.map(({ p, u }) => ({ id: p.id, fullName: u.fullName, email: u.email, phone: maskPhone(u.phone), birthDate: p.birthDate })));
});

type Item = { patientId: number; userId: number; testCode: string; value: number; takenAt: Date; note: string };

async function saveBatch(items: Item[], source: "lab" | "import", enteredBy: number) {
  const inserted = await db.transaction(async (tx) => tx.insert(labResults).values(items.map((it) => {
    const t = LAB_TESTS[it.testCode];
    return { patientId: it.patientId, testCode: it.testCode, testName: t.name, value: it.value, unit: t.unit, refMin: t.min, refMax: t.max,
      status: labStatus(it.value, t.min, t.max), note: it.note, takenAt: it.takenAt, source, enteredBy };
  })).returning());
  // one notification per patient per batch
  const byUser = new Map<number, Item[]>();
  for (const it of items) byUser.set(it.userId, [...(byUser.get(it.userId) ?? []), it]);
  for (const [userId, list] of byUser) {
    const names = list.map((x) => LAB_TESTS[x.testCode].name);
    await notify(userId, "lab", "Талдау нәтижелері дайын", `${names.slice(0, 4).join(", ")}${names.length > 4 ? ` және тағы ${names.length - 4}` : ""}`, "/patient/labs");
  }
  return inserted;
}

/** Results for one patient (one sample, several tests). */
labRouter.post("/results", async (req, res) => {
  const d = z.object({
    patientId: z.number().int().positive(),
    takenAt: z.string().optional(),
    results: z.array(z.object({ testCode: z.enum(Object.keys(LAB_TESTS) as [string, ...string[]]), value: z.number().finite().min(0).max(100000) }))
      .min(1, "кемінде бір көрсеткіш енгізіңіз").max(30),
    note: z.string().max(500).default(""),
  }).parse(req.body);
  const [p] = await db.select().from(patients).where(eq(patients.id, d.patientId));
  if (!p) throw notFound("Пациент табылмады");
  const takenAt = d.takenAt ? parseLocal(d.takenAt) : now();
  if (!takenAt || takenAt > now()) throw badRequest("Сынама алынған уақыт дұрыс емес (болашақ болмауы керек)");
  const rows = await saveBatch(d.results.map((r) => ({ patientId: p.id, userId: p.userId, testCode: r.testCode, value: r.value, takenAt, note: d.note })), "lab", req.user!.id);
  await audit(req.user!, "ADD_LAB", p.id, d.results.map((r) => r.testCode).join(","));
  res.status(201).json(rows.map((l) => ({ ...l, takenAt: localIso(l.takenAt) })));
});

/**
 * CSV import from the lab system. Columns: patient_email; test_code; value; taken_at (optional); note (optional)
 * dryRun=true -> only checks and returns a preview. Saving is all-or-nothing: one bad row -> nothing is saved.
 */
labRouter.post("/import", async (req, res) => {
  const d = z.object({ csv: z.string().min(1, "файл бос").max(1_000_000), dryRun: z.boolean().default(false) }).parse(req.body);
  const { headers, rows } = parseCsv(d.csv);
  const need = ["patient_email", "test_code", "value"];
  const missing = need.filter((h) => !headers.includes(h));
  if (missing.length) throw badRequest(`CSV-де бағандар жоқ: ${missing.join(", ")}. Үлгіні жүктеп алыңыз.`);
  if (!rows.length) throw badRequest("CSV-де деректер жолы жоқ");
  if (rows.length > 2000) throw badRequest("Бір реттік жүктеу — 2000 жолға дейін");

  const emails = [...new Set(rows.map((r) => r.data.patient_email.toLowerCase()))];
  const found = await db.select({ p: patients, u: users }).from(patients).innerJoin(users, eq(patients.userId, users.id));
  const byEmail = new Map(found.filter(({ u }) => emails.includes(u.email)).map(({ p, u }) => [u.email, { p, u }]));

  const errors: { line: number; message: string }[] = [];
  const items: Item[] = [];
  const preview: { line: number; patient: string; test: string; value: number; unit: string; status: string }[] = [];
  for (const { line, data } of rows) {
    const who = byEmail.get(data.patient_email.toLowerCase());
    const code = data.test_code.toUpperCase();
    const t = LAB_TESTS[code];
    const value = parseNumber(data.value);
    const takenAt = data.taken_at ? parseCsvDate(data.taken_at) : now();
    const problems = [
      !who && `пациент табылмады: «${data.patient_email}»`,
      !t && `белгісіз талдау коды: «${data.test_code}»`,
      value == null && `мән сан емес: «${data.value}»`,
      value != null && (value < 0 || value > 100000) && "мән шектен тыс",
      !takenAt && `уақыт дұрыс емес: «${data.taken_at}» (01.12.2026 08:30)`,
      takenAt && takenAt > now() && `уақыт болашақта: «${data.taken_at}»`,
    ].filter(Boolean) as string[];
    if (problems.length) { errors.push({ line, message: problems.join("; ") }); continue; }
    items.push({ patientId: who!.p.id, userId: who!.u.id, testCode: code, value: value!, takenAt: takenAt!, note: (data.note ?? "").slice(0, 500) });
    preview.push({ line, patient: who!.u.fullName, test: t.name, value: value!, unit: t.unit, status: labStatus(value!, t.min, t.max) });
  }
  const summary = { total: rows.length, valid: items.length, patients: new Set(items.map((i) => i.patientId)).size, errors, preview: preview.slice(0, 200) };
  if (d.dryRun) { res.json({ ...summary, saved: 0 }); return; }
  if (errors.length) { res.status(400).json({ error: `${errors.length} жолда қате бар — ештеңе сақталмады. Түзетіп, қайта жүктеңіз.`, ...summary, saved: 0 }); return; }
  await saveBatch(items, "import", req.user!.id);
  for (const pid of new Set(items.map((i) => i.patientId))) await audit(req.user!, "IMPORT_LABS", pid, `${items.filter((i) => i.patientId === pid).length} нәтиже`);
  res.status(201).json({ ...summary, saved: items.length });
});

/** What this lab worker entered recently + today's counters. */
labRouter.get("/dashboard", async (req, res) => {
  const today = startOfDay(now());
  const rows = await db.select({ l: labResults, name: users.fullName }).from(labResults)
    .innerJoin(patients, eq(labResults.patientId, patients.id)).innerJoin(users, eq(patients.userId, users.id))
    .where(eq(labResults.enteredBy, req.user!.id)).orderBy(desc(labResults.id)).limit(50);
  const todays = await db.select().from(labResults).where(and(eq(labResults.enteredBy, req.user!.id), gte(labResults.takenAt, today)));
  res.json({
    today: { results: todays.length, patients: new Set(todays.map((l) => l.patientId)).size, abnormal: todays.filter((l) => l.status !== "NORMAL").length },
    recent: rows.map(({ l, name }) => ({ id: l.id, patientName: name, testName: l.testName, value: l.value, unit: l.unit, status: l.status, source: l.source, takenAt: localIso(l.takenAt) })),
  });
});
