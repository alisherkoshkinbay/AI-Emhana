/**
 * Doctor cabinet. ACCESS RULE: a doctor sees a patient's data only if that patient has
 * (or had) an appointment with this doctor. Everything is checked on the server.
 */
import { Router } from "express";
import { and, desc, eq, gte, ilike, inArray, lt, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client.js";
import { appointments, labResults, medicalRecords, patients, users } from "../db/schema.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import { LAB_TESTS, SPECIALTIES, labStatus } from "../lib/catalog.js";
import { addDays, localIso, now, parseLocal, startOfDay } from "../lib/time.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { notify } from "../services/notify.js";
import { audit } from "../services/audit.js";

export const doctorRouter = Router();
doctorRouter.use(requireAuth, requireRole("DOCTOR"));

const did = (req: Express.Request) => {
  if (!req.user?.doctorId) throw forbidden("Дәрігер профилі жоқ");
  return req.user.doctorId;
};

async function scheduleRows(doctorId: number, from: Date, to: Date) {
  const rows = await db.select({ a: appointments, p: patients, u: users }).from(appointments)
    .innerJoin(patients, eq(appointments.patientId, patients.id)).innerJoin(users, eq(patients.userId, users.id))
    .where(and(eq(appointments.doctorId, doctorId), gte(appointments.startAt, from), lt(appointments.startAt, to)))
    .orderBy(appointments.startAt);
  return rows.map(({ a, p, u }) => ({
    id: a.id, startAt: localIso(a.startAt), endAt: localIso(a.endAt), status: a.status, reason: a.reason, urgency: a.urgency,
    patient: { id: p.id, fullName: u.fullName, birthDate: p.birthDate, phone: u.phone },
  }));
}

/** Patients that belong to this doctor = have at least one appointment with them. */
async function myPatientIds(doctorId: number) {
  const rows = await db.selectDistinct({ id: appointments.patientId }).from(appointments).where(eq(appointments.doctorId, doctorId));
  return rows.map((r) => r.id);
}
async function assertMyPatient(doctorId: number, patientId: number) {
  if (!(await myPatientIds(doctorId)).includes(patientId)) throw notFound("Пациент табылмады немесе сізге тіркелмеген");
}

doctorRouter.get("/dashboard", async (req, res) => {
  const id = did(req);
  const today = startOfDay(now());
  const todays = await scheduleRows(id, today, addDays(today, 1));
  const week = await scheduleRows(id, addDays(today, -6), addDays(today, 1));
  const byDay = Array.from({ length: 7 }, (_, i) => {
    const d = localIso(addDays(today, i - 6)).slice(0, 10);
    return { day: d, completed: week.filter((a) => a.startAt.startsWith(d) && a.status === "COMPLETED").length,
      noShow: week.filter((a) => a.startAt.startsWith(d) && a.status === "NO_SHOW").length };
  });
  res.json({
    today: todays,
    stats: {
      todayTotal: todays.filter((a) => a.status !== "CANCELLED").length,
      todayDone: todays.filter((a) => a.status === "COMPLETED").length,
      patients: (await myPatientIds(id)).length,
      urgentToday: todays.filter((a) => a.urgency === "ORANGE" && a.status !== "CANCELLED").length,
    },
    week: byDay,
  });
});

doctorRouter.get("/schedule", async (req, res) => {
  const from = parseLocal(String(req.query.from ?? "")) ?? startOfDay(now());
  const to = parseLocal(String(req.query.to ?? "")) ?? addDays(from, 7);
  res.json(await scheduleRows(did(req), from, to));
});

/** My patients, with search by name / phone. */
doctorRouter.get("/patients", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const ids = await myPatientIds(did(req));
  if (!ids.length) return res.json([]);
  const rows = await db.select({ p: patients, u: users }).from(patients).innerJoin(users, eq(patients.userId, users.id))
    .where(and(inArray(patients.id, ids), q ? or(ilike(users.fullName, `%${q}%`), ilike(users.phone, `%${q}%`)) : undefined))
    .orderBy(users.fullName);
  const last = await db.select().from(appointments).where(and(eq(appointments.doctorId, did(req)), inArray(appointments.patientId, ids)))
    .orderBy(desc(appointments.startAt));
  res.json(rows.map(({ p, u }) => {
    const visits = last.filter((a) => a.patientId === p.id);
    return { id: p.id, fullName: u.fullName, phone: u.phone, birthDate: p.birthDate, gender: p.gender,
      visits: visits.length, lastVisit: visits[0] ? localIso(visits[0].startAt) : null };
  }));
});

doctorRouter.get("/patients/:id", async (req, res) => {
  const patientId = Number(req.params.id);
  await assertMyPatient(did(req), patientId);
  await audit(req.user!, "VIEW_CARD", patientId);
  const [{ p, u }] = await db.select({ p: patients, u: users }).from(patients).innerJoin(users, eq(patients.userId, users.id)).where(eq(patients.id, patientId));
  const recs = await db.select().from(medicalRecords).where(eq(medicalRecords.patientId, patientId)).orderBy(desc(medicalRecords.createdAt));
  const labs = await db.select().from(labResults).where(eq(labResults.patientId, patientId)).orderBy(desc(labResults.takenAt));
  const appts = await db.select().from(appointments).where(and(eq(appointments.patientId, patientId), eq(appointments.doctorId, did(req)))).orderBy(desc(appointments.startAt));
  res.json({
    id: p.id, fullName: u.fullName, phone: u.phone, email: u.email, birthDate: p.birthDate, gender: p.gender,
    bloodType: p.bloodType, allergies: p.allergies, chronicConditions: p.chronicConditions,
    records: recs.map((r) => ({ ...r, createdAt: localIso(r.createdAt) })),
    labs: labs.map((l) => ({ ...l, takenAt: localIso(l.takenAt) })),
    appointments: appts.map((a) => ({ id: a.id, startAt: localIso(a.startAt), status: a.status, reason: a.reason, urgency: a.urgency })),
  });
});

const recordSchema = z.object({
  appointmentId: z.number().int().positive().optional(),
  complaints: z.string().max(2000).default(""),
  diagnosis: z.string().trim().min(2, "диагнозды жазыңыз").max(255),
  conclusion: z.string().max(4000).default(""),
  prescription: z.string().max(4000).default(""),
  completeAppointment: z.boolean().default(true),
});

/** Medical record + conclusion. Optionally marks the linked appointment COMPLETED. */
doctorRouter.post("/patients/:id/records", async (req, res) => {
  const patientId = Number(req.params.id), doctorId = did(req);
  await assertMyPatient(doctorId, patientId);
  const d = recordSchema.parse(req.body);
  if (d.appointmentId) {
    const [a] = await db.select().from(appointments).where(eq(appointments.id, d.appointmentId));
    if (!a || a.doctorId !== doctorId || a.patientId !== patientId) throw badRequest("Қабылдау бұл пациентке тиесілі емес");
    if (d.completeAppointment) await db.update(appointments).set({ status: "COMPLETED" }).where(eq(appointments.id, a.id));
  }
  const [rec] = await db.insert(medicalRecords).values({ patientId, doctorId, appointmentId: d.appointmentId, complaints: d.complaints,
    diagnosis: d.diagnosis, conclusion: d.conclusion, prescription: d.prescription }).returning();
  const [p] = await db.select().from(patients).where(eq(patients.id, patientId));
  await audit(req.user!, "ADD_RECORD", patientId, d.diagnosis);
  await notify(p.userId, "record", "Дәрігер қорытынды жазды", `${req.user!.fullName}: ${d.diagnosis}`, "/patient/records");
  res.status(201).json({ ...rec, createdAt: localIso(rec.createdAt) });
});

const labSchema = z.object({
  testCode: z.enum(Object.keys(LAB_TESTS) as [string, ...string[]]),
  value: z.number().finite(),
  note: z.string().max(500).default(""),
});

doctorRouter.post("/patients/:id/labs", async (req, res) => {
  const patientId = Number(req.params.id), doctorId = did(req);
  await assertMyPatient(doctorId, patientId);
  const d = labSchema.parse(req.body);
  const t = LAB_TESTS[d.testCode];
  const [lab] = await db.insert(labResults).values({ patientId, doctorId, testCode: d.testCode, testName: t.name, value: d.value,
    unit: t.unit, refMin: t.min, refMax: t.max, status: labStatus(d.value, t.min, t.max), note: d.note, source: "doctor", enteredBy: req.user!.id }).returning();
  await audit(req.user!, "ADD_LAB", patientId, d.testCode);
  const [p] = await db.select().from(patients).where(eq(patients.id, patientId));
  await notify(p.userId, "lab", "Жаңа талдау нәтижесі", `${t.name}: ${d.value} ${t.unit}`, "/patient/labs");
  res.status(201).json({ ...lab, takenAt: localIso(lab.takenAt) });
});

const STATUS_FLOW: Record<string, string[]> = {
  BOOKED: ["CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "NO_SHOW", "CANCELLED"],
};

doctorRouter.patch("/appointments/:id/status", async (req, res) => {
  const { status } = z.object({ status: z.enum(["CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"]) }).parse(req.body);
  const [a] = await db.select().from(appointments).where(eq(appointments.id, Number(req.params.id)));
  if (!a || a.doctorId !== did(req)) throw notFound("Қабылдау табылмады");
  if (!STATUS_FLOW[a.status]?.includes(status)) throw badRequest(`Мәртебені ${a.status} → ${status} өзгертуге болмайды`);
  await db.update(appointments).set({ status, cancelReason: status === "CANCELLED" ? "Дәрігер болдырмады" : a.cancelReason }).where(eq(appointments.id, a.id));
  const [p] = await db.select().from(patients).where(eq(patients.id, a.patientId));
  const label = { CONFIRMED: "расталды", COMPLETED: "аяқталды", NO_SHOW: "«келмеді» деп белгіленді", CANCELLED: "болдырылмады" }[status];
  await notify(p.userId, "appointment", `Қабылдау ${label}`, `${req.user!.fullName}, ${localIso(a.startAt).replace("T", " ").slice(0, 16)}`, "/patient/appointments");
  res.json({ ok: true, status });
});

export const doctorSpecialtyName = (code: string) => SPECIALTIES[code as keyof typeof SPECIALTIES]?.name ?? code;
