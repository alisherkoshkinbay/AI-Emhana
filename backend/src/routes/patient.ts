/** Patient cabinet. Every query is filtered by req.user.patientId — a patient never sees others' data. */
import { Router } from "express";
import { and, desc, eq, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client.js";
import { aiMessages, appointments, auditLog, clinics, doctors, labResults, medicalRecords, notifications, patients, regions, users } from "../db/schema.js";
import { badRequest, conflict, forbidden, isUniqueViolation, notFound } from "../lib/errors.js";
import { SPECIALTIES } from "../lib/catalog.js";
import { localIso, now, parseLocal } from "../lib/time.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { reply, type ChatTurn } from "../services/assistant.js";
import { ACTIVE, getDoctor, insertAppointment, validateSlot } from "../services/booking.js";
import { notify } from "../services/notify.js";
import { phoneSchema } from "./auth.js";
import { actionName } from "../services/audit.js";

export const patientRouter = Router();
patientRouter.use(requireAuth, requireRole("PATIENT"));

const pid = (req: Express.Request) => {
  if (!req.user?.patientId) throw forbidden("Пациент профилі жоқ");
  return req.user.patientId;
};

const ageOf = (birth: string | null) => {
  if (!birth) return null;
  const b = new Date(birth), n = now();
  return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
};

// ---------------------------------------------------------------- profile
patientRouter.get("/profile", async (req, res) => {
  const [row] = await db.select({ p: patients, u: users, r: regions }).from(patients)
    .innerJoin(users, eq(patients.userId, users.id)).leftJoin(regions, eq(patients.regionId, regions.id))
    .where(eq(patients.id, pid(req)));
  const { p, u, r } = row;
  res.json({
    fullName: u.fullName, email: u.email, phone: u.phone, birthDate: p.birthDate, age: ageOf(p.birthDate),
    gender: p.gender, bloodType: p.bloodType, allergies: p.allergies, chronicConditions: p.chronicConditions,
    address: p.address, regionCode: r?.code ?? null, regionName: r?.name ?? null,
  });
});

const profileSchema = z.object({
  fullName: z.string().trim().min(3).max(120),
  phone: phoneSchema,
  birthDate: z.iso.date().nullable().optional(),
  gender: z.enum(["male", "female"]).nullable().optional(),
  bloodType: z.enum(["O(I)+", "O(I)-", "A(II)+", "A(II)-", "B(III)+", "B(III)-", "AB(IV)+", "AB(IV)-"]).nullable().optional(),
  allergies: z.string().max(500).default(""),
  chronicConditions: z.string().max(500).default(""),
  address: z.string().max(200).default(""),
  regionCode: z.string().max(32).nullable().optional(),
});

patientRouter.put("/profile", async (req, res) => {
  const d = profileSchema.parse(req.body);
  let regionId: number | null = null;
  if (d.regionCode) {
    const [r] = await db.select().from(regions).where(eq(regions.code, d.regionCode));
    if (!r) throw badRequest("Өңір табылмады");
    regionId = r.id;
  }
  await db.update(users).set({ fullName: d.fullName, phone: d.phone ?? null }).where(eq(users.id, req.user!.id));
  await db.update(patients).set({
    birthDate: d.birthDate ?? null, gender: d.gender ?? null, bloodType: d.bloodType ?? null,
    allergies: d.allergies, chronicConditions: d.chronicConditions, address: d.address, regionId,
  }).where(eq(patients.id, pid(req)));
  res.json({ ok: true });
});

// ---------------------------------------------------------------- appointments
export async function appointmentRows(where: SQL | undefined) {
  const rows = await db.select({ a: appointments, d: doctors, du: users, c: clinics })
    .from(appointments).innerJoin(doctors, eq(appointments.doctorId, doctors.id))
    .innerJoin(users, eq(doctors.userId, users.id)).innerJoin(clinics, eq(doctors.clinicId, clinics.id))
    .where(where).orderBy(desc(appointments.startAt));
  return rows.map(({ a, d, du, c }) => ({
    id: a.id, startAt: localIso(a.startAt), endAt: localIso(a.endAt), status: a.status, reason: a.reason,
    urgency: a.urgency, cancelReason: a.cancelReason,
    doctor: { id: d.id, fullName: du.fullName, specialty: d.specialty, specialtyName: SPECIALTIES[d.specialty as keyof typeof SPECIALTIES]?.name, room: d.room },
    clinic: { name: c.name, address: c.address },
  }));
}

patientRouter.get("/appointments", async (req, res) => {
  res.json(await appointmentRows(eq(appointments.patientId, pid(req))));
});

const bookSchema = z.object({
  doctorId: z.number().int().positive(),
  startAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "уақыт форматы қате"),
  reason: z.string().max(500).default(""),
  urgency: z.enum(["RED", "ORANGE", "YELLOW", "GREEN"]).default("GREEN"),
});

patientRouter.post("/appointments", async (req, res) => {
  const d = bookSchema.parse(req.body);
  if (d.urgency === "RED") throw badRequest("Шұғыл жағдайда онлайн жазылмай, 103-ке қоңырау шалыңыз");
  const doctor = await getDoctor(d.doctorId);
  const startAt = parseLocal(d.startAt)!;
  const endAt = await validateSlot(doctor, startAt, pid(req));
  const a = await insertAppointment({ patientId: pid(req), doctorId: doctor.id, startAt, endAt, reason: d.reason, urgency: d.urgency });
  const [du] = await db.select().from(users).where(eq(users.id, doctor.userId));
  await notify(req.user!.id, "appointment", "Қабылдауға жазылдыңыз", `${du.fullName}, ${localIso(startAt).replace("T", " ").slice(0, 16)}, ${doctor.room}-кабинет`, "/patient/appointments");
  await notify(doctor.userId, "appointment", "Жаңа жазылу", `${req.user!.fullName}, ${localIso(startAt).replace("T", " ").slice(0, 16)}`, "/doctor/schedule");
  res.status(201).json((await appointmentRows(eq(appointments.id, a.id)))[0]);
});

async function ownActive(req: Express.Request, id: number) {
  const [a] = await db.select().from(appointments).where(eq(appointments.id, id));
  // 404, not 403, for other people's appointments: don't reveal that the id exists
  if (!a || a.patientId !== pid(req)) throw notFound("Жазылу табылмады");
  if (!(ACTIVE as readonly string[]).includes(a.status)) throw badRequest("Бұл қабылдауды енді өзгертуге болмайды");
  return a;
}

/** Reschedule to another free time of the same doctor. */
patientRouter.patch("/appointments/:id", async (req, res) => {
  const a = await ownActive(req, Number(req.params.id));
  const { startAt: s } = z.object({ startAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/) }).parse(req.body);
  const doctor = await getDoctor(a.doctorId);
  const startAt = parseLocal(s)!;
  const endAt = await validateSlot(doctor, startAt, pid(req), a.id);
  try {
    await db.update(appointments).set({ startAt, endAt, status: "BOOKED" }).where(eq(appointments.id, a.id));
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict("Бұл уақытты біреу жаңа ғана алып қойды");
    throw e;
  }
  await notify(doctor.userId, "appointment", "Қабылдау уақыты өзгерді", `${req.user!.fullName}: ${s.replace("T", " ").slice(0, 16)}`, "/doctor/schedule");
  res.json((await appointmentRows(eq(appointments.id, a.id)))[0]);
});

patientRouter.post("/appointments/:id/cancel", async (req, res) => {
  const a = await ownActive(req, Number(req.params.id));
  const { reason } = z.object({ reason: z.string().max(300).default("") }).parse(req.body ?? {});
  await db.update(appointments).set({ status: "CANCELLED", cancelReason: reason || "Пациент болдырмады" }).where(eq(appointments.id, a.id));
  const doctor = await getDoctor(a.doctorId);
  await notify(doctor.userId, "appointment", "Жазылу болдырылмады", `${req.user!.fullName}, ${localIso(a.startAt).replace("T", " ").slice(0, 16)}`, "/doctor/schedule");
  res.json({ ok: true });
});

// ---------------------------------------------------------------- medical card & labs
patientRouter.get("/records", async (req, res) => {
  const rows = await db.select({ m: medicalRecords, d: doctors, du: users }).from(medicalRecords)
    .innerJoin(doctors, eq(medicalRecords.doctorId, doctors.id)).innerJoin(users, eq(doctors.userId, users.id))
    .where(eq(medicalRecords.patientId, pid(req))).orderBy(desc(medicalRecords.createdAt));
  res.json(rows.map(({ m, d, du }) => ({ ...m, createdAt: localIso(m.createdAt), doctorName: du.fullName, specialtyName: SPECIALTIES[d.specialty as keyof typeof SPECIALTIES]?.name })));
});

/** Transparency: who opened or changed my medical card (from the audit log). */
patientRouter.get("/access-log", async (req, res) => {
  const rows = await db.select({ a: auditLog, name: users.fullName }).from(auditLog).leftJoin(users, eq(auditLog.userId, users.id))
    .where(eq(auditLog.patientId, pid(req))).orderBy(desc(auditLog.id)).limit(50);
  res.json(rows.map(({ a, name }) => ({ id: a.id, actorName: name ?? "—", role: a.role, action: a.action, actionName: actionName(a.action), createdAt: localIso(a.createdAt) })));
});

patientRouter.get("/labs", async (req, res) => {
  const rows = await db.select().from(labResults).where(eq(labResults.patientId, pid(req))).orderBy(desc(labResults.takenAt));
  res.json(rows.map((l) => ({ ...l, takenAt: localIso(l.takenAt) })));
});

// ---------------------------------------------------------------- dashboard
patientRouter.get("/dashboard", async (req, res) => {
  const id = pid(req);
  const all = await appointmentRows(eq(appointments.patientId, id));
  const upcoming = all.filter((a) => (ACTIVE as readonly string[]).includes(a.status) && a.startAt >= localIso(now())).reverse();
  const labs = await db.select().from(labResults).where(eq(labResults.patientId, id)).orderBy(desc(labResults.takenAt));
  const [{ unread }] = await db.select({ unread: db.$count(notifications, and(eq(notifications.userId, req.user!.id), eq(notifications.isRead, false))) }).from(users).where(eq(users.id, req.user!.id));
  const records = await db.select({ id: medicalRecords.id }).from(medicalRecords).where(eq(medicalRecords.patientId, id));
  res.json({
    nextAppointment: upcoming[0] ?? null,
    upcomingCount: upcoming.length,
    completedCount: all.filter((a) => a.status === "COMPLETED").length,
    recordsCount: records.length,
    labsOutOfRange: labs.filter((l) => l.status !== "NORMAL").length,
    latestLabs: labs.slice(0, 5).map((l) => ({ ...l, takenAt: localIso(l.takenAt) })),
    unreadNotifications: unread,
    visitsByMonth: Object.entries(all.filter((a) => a.status === "COMPLETED").reduce<Record<string, number>>((acc, a) => {
      const m = a.startAt.slice(0, 7); acc[m] = (acc[m] ?? 0) + 1; return acc;
    }, {})).sort().map(([month, count]) => ({ month, count })),
  });
});

// ---------------------------------------------------------------- AI assistant
patientRouter.get("/ai/messages", async (req, res) => {
  const rows = await db.select().from(aiMessages).where(eq(aiMessages.userId, req.user!.id)).orderBy(aiMessages.id);
  res.json(rows.map((m) => ({ id: m.id, role: m.role, content: m.content, meta: m.meta ? JSON.parse(m.meta) : null, createdAt: localIso(m.createdAt) })));
});

patientRouter.post("/ai/chat", async (req, res) => {
  const { message } = z.object({ message: z.string().trim().min(1, "хабарлама бос").max(1000) }).parse(req.body);
  const history = (await db.select().from(aiMessages).where(eq(aiMessages.userId, req.user!.id)).orderBy(desc(aiMessages.id)).limit(10))
    .reverse().map((m) => ({ role: m.role, content: m.content, meta: m.meta ? JSON.parse(m.meta) : null })) as ChatTurn[];
  const [p] = await db.select().from(patients).where(eq(patients.id, pid(req)));
  const labs = await db.select().from(labResults).where(eq(labResults.patientId, p.id)).orderBy(desc(labResults.takenAt));
  const r = await reply(message, history, { age: ageOf(p.birthDate), labs });
  await db.insert(aiMessages).values([
    { userId: req.user!.id, role: "user", content: message },
    { userId: req.user!.id, role: "assistant", content: r.content, meta: JSON.stringify(r.meta) },
  ]);
  res.json({ role: "assistant", content: r.content, meta: r.meta, source: r.source });
});

patientRouter.delete("/ai/messages", async (req, res) => {
  await db.delete(aiMessages).where(eq(aiMessages.userId, req.user!.id));
  res.json({ ok: true });
});

