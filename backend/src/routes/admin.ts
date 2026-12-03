/** Admin panel: accounts, patients, doctors, appointments, statistics. */
import { Router } from "express";
import bcrypt from "bcryptjs";
import { and, count, desc, eq, gte, ilike, lt, or, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "../db/client.js";
import { appointments, auditLog, clinics, doctors, labResults, medicalRecords, patients, regions, users } from "../db/schema.js";
import { parseCsv, parseCsvDate, parseNumber } from "../lib/csv.js";
import { actionName, audit } from "../services/audit.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import { SPECIALTIES, SPECIALTY_CODES } from "../lib/catalog.js";
import { addDays, isoDay, localIso, now, parseLocal, startOfDay } from "../lib/time.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { notify } from "../services/notify.js";
import { passwordSchema, phoneSchema } from "./auth.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));

// ---------------------------------------------------------------- statistics
adminRouter.get("/stats", async (_req, res) => {
  const today = startOfDay(now());
  const from = addDays(today, -29);
  const [[{ patientsCount }], [{ doctorsCount }], [{ recordsCount }], [{ labsCount }]] = await Promise.all([
    db.select({ patientsCount: count() }).from(patients),
    db.select({ doctorsCount: count() }).from(doctors),
    db.select({ recordsCount: count() }).from(medicalRecords),
    db.select({ labsCount: count() }).from(labResults),
  ]);
  const appts = await db.select({ a: appointments, d: doctors }).from(appointments).innerJoin(doctors, eq(appointments.doctorId, doctors.id))
    .where(gte(appointments.startAt, from));
  const past = appts.filter(({ a }) => a.startAt < now() && ["COMPLETED", "NO_SHOW"].includes(a.status));
  const byDay = Array.from({ length: 30 }, (_, i) => {
    const d = localIso(addDays(from, i)).slice(0, 10);
    const day = appts.filter(({ a }) => localIso(a.startAt).startsWith(d));
    return { day: d.slice(5), total: day.filter(({ a }) => a.status !== "CANCELLED").length, cancelled: day.filter(({ a }) => a.status === "CANCELLED").length };
  });
  const bySpecialty = SPECIALTY_CODES.map((c) => ({ code: c, name: SPECIALTIES[c].name, count: appts.filter(({ d, a }) => d.specialty === c && a.status !== "CANCELLED").length }))
    .sort((a, b) => b.count - a.count);
  const byStatus = ["BOOKED", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"].map((s) => ({ status: s, count: appts.filter(({ a }) => a.status === s).length }));
  const todayAppts = appts.filter(({ a }) => a.startAt >= today && a.startAt < addDays(today, 1) && a.status !== "CANCELLED").length;
  res.json({
    totals: { patients: patientsCount, doctors: doctorsCount, records: recordsCount, labs: labsCount, appointments30d: appts.length, today: todayAppts },
    noShowRate: past.length ? Math.round((past.filter(({ a }) => a.status === "NO_SHOW").length / past.length) * 1000) / 10 : 0,
    cancelRate: appts.length ? Math.round((appts.filter(({ a }) => a.status === "CANCELLED").length / appts.length) * 1000) / 10 : 0,
    byDay, bySpecialty, byStatus,
  });
});

// ---------------------------------------------------------------- accounts (search + filter)
adminRouter.get("/users", async (req, res) => {
  const q = z.object({
    q: z.string().trim().max(60).optional(),
    role: z.enum(["PATIENT", "DOCTOR", "ADMIN", "LAB"]).optional(),
    active: z.enum(["true", "false"]).optional(),
  }).parse(req.query);
  const filters: (SQL | undefined)[] = [];
  if (q.role) filters.push(eq(users.role, q.role));
  if (q.active) filters.push(eq(users.isActive, q.active === "true"));
  if (q.q) filters.push(or(ilike(users.fullName, `%${q.q}%`), ilike(users.email, `%${q.q}%`), ilike(users.phone, `%${q.q}%`)));
  const rows = await db.select({ u: users, p: patients, d: doctors }).from(users)
    .leftJoin(patients, eq(patients.userId, users.id)).leftJoin(doctors, eq(doctors.userId, users.id))
    .where(and(...filters)).orderBy(desc(users.createdAt));
  res.json(rows.map(({ u, p, d }) => ({
    id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, role: u.role, isActive: u.isActive, createdAt: localIso(u.createdAt),
    patientId: p?.id ?? null, birthDate: p?.birthDate ?? null,
    doctorId: d?.id ?? null, specialty: d?.specialty ?? null, specialtyName: d ? SPECIALTIES[d.specialty as keyof typeof SPECIALTIES]?.name : null, room: d?.room ?? null,
  })));
});

const baseUser = {
  fullName: z.string().trim().min(3).max(120),
  email: z.email().transform((v) => v.toLowerCase()),
  password: passwordSchema,
  phone: phoneSchema,
};

async function createUser(data: { fullName: string; email: string; password: string; phone?: string }, role: "PATIENT" | "DOCTOR") {
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, data.email));
  if (exists) throw conflict("Бұл email тіркелген");
  const [u] = await db.insert(users).values({ fullName: data.fullName, email: data.email, phone: data.phone,
    passwordHash: await bcrypt.hash(data.password, 10), role }).returning();
  return u;
}

adminRouter.post("/patients", async (req, res) => {
  const d = z.object({ ...baseUser, birthDate: z.iso.date().optional(), gender: z.enum(["male", "female"]).optional() }).parse(req.body);
  const u = await createUser(d, "PATIENT");
  const [p] = await db.insert(patients).values({ userId: u.id, birthDate: d.birthDate, gender: d.gender }).returning();
  res.status(201).json({ id: u.id, patientId: p.id });
});

adminRouter.post("/doctors", async (req, res) => {
  const d = z.object({
    ...baseUser,
    specialty: z.enum(SPECIALTY_CODES as [string, ...string[]]),
    clinicId: z.number().int().positive(),
    room: z.string().trim().min(1).max(16),
    experienceYears: z.number().int().min(0).max(60).default(1),
    slotMinutes: z.number().int().refine((v) => [15, 20, 30, 40, 60].includes(v), "15/20/30/40/60 минут").default(20),
    bio: z.string().max(500).default(""),
  }).parse(req.body);
  const [clinic] = await db.select().from(clinics).where(eq(clinics.id, d.clinicId));
  if (!clinic) throw badRequest("Емхана табылмады");
  const u = await createUser(d, "DOCTOR");
  const [doc] = await db.insert(doctors).values({ userId: u.id, specialty: d.specialty, clinicId: d.clinicId, room: d.room,
    experienceYears: d.experienceYears, slotMinutes: d.slotMinutes, bio: d.bio }).returning();
  await notify(u.id, "system", "Дәрігер аккаунтыңыз ашылды", "Кестеңіз бен пациенттеріңіз «Дәрігер кабинетінде».", "/doctor");
  res.status(201).json({ id: u.id, doctorId: doc.id });
});

adminRouter.patch("/users/:id", async (req, res) => {
  const id = Number(req.params.id);
  const d = z.object({
    fullName: z.string().trim().min(3).max(120).optional(),
    phone: phoneSchema,
    isActive: z.boolean().optional(),
    password: passwordSchema.optional(),
    room: z.string().trim().min(1).max(16).optional(),
    specialty: z.enum(SPECIALTY_CODES as [string, ...string[]]).optional(),
  }).parse(req.body);
  if (id === req.user!.id && d.isActive === false) throw badRequest("Өз аккаунтыңызды бұғаттай алмайсыз");
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) throw notFound("Пайдаланушы табылмады");
  await db.update(users).set({
    ...(d.fullName ? { fullName: d.fullName } : {}),
    ...(d.phone !== undefined ? { phone: d.phone } : {}),
    ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
    ...(d.password ? { passwordHash: await bcrypt.hash(d.password, 10) } : {}),
  }).where(eq(users.id, id));
  if (u.role === "DOCTOR" && (d.room || d.specialty)) {
    await db.update(doctors).set({ ...(d.room ? { room: d.room } : {}), ...(d.specialty ? { specialty: d.specialty } : {}) }).where(eq(doctors.userId, id));
  }
  res.json({ ok: true });
});

adminRouter.delete("/users/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user!.id) throw badRequest("Өз аккаунтыңызды жоя алмайсыз");
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) throw notFound("Пайдаланушы табылмады");
  if (u.role === "DOCTOR") {
    // Doctors with medical records are deactivated instead: records must stay for the patients.
    const [doc] = await db.select().from(doctors).where(eq(doctors.userId, id));
    const [{ n }] = await db.select({ n: count() }).from(medicalRecords).where(eq(medicalRecords.doctorId, doc.id));
    if (n > 0) {
      await db.update(users).set({ isActive: false }).where(eq(users.id, id));
      return res.json({ ok: true, deactivated: true, message: "Дәрігердің медициналық жазбалары бар, сондықтан аккаунт жойылмай, бұғатталды" });
    }
  }
  await db.delete(users).where(eq(users.id, id));   // cascades to patient/doctor profile, appointments, notifications
  res.json({ ok: true, deleted: true });
});

// ---------------------------------------------------------------- appointments monitoring
adminRouter.get("/appointments", async (req, res) => {
  const q = z.object({
    status: z.enum(["BOOKED", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"]).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    q: z.string().trim().max(60).optional(),
  }).parse(req.query);
  const pu = alias(users, "pu"), du = alias(users, "du");
  const filters: (SQL | undefined)[] = [];
  if (q.status) filters.push(eq(appointments.status, q.status));
  if (q.date) { const d = parseLocal(q.date)!; filters.push(gte(appointments.startAt, d), lt(appointments.startAt, addDays(d, 1))); }
  if (q.q) filters.push(or(ilike(pu.fullName, `%${q.q}%`), ilike(du.fullName, `%${q.q}%`)));
  const rows = await db.select({ a: appointments, p: patients, pu, d: doctors, du, c: clinics }).from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId)).innerJoin(pu, eq(pu.id, patients.userId))
    .innerJoin(doctors, eq(doctors.id, appointments.doctorId)).innerJoin(du, eq(du.id, doctors.userId))
    .innerJoin(clinics, eq(clinics.id, doctors.clinicId))
    .where(and(...filters)).orderBy(desc(appointments.startAt)).limit(200);
  res.json(rows.map(({ a, p, pu, d, du, c }) => ({
    id: a.id, startAt: localIso(a.startAt), status: a.status, reason: a.reason, urgency: a.urgency,
    patient: { id: p.id, fullName: pu.fullName },
    doctor: { id: d.id, fullName: du.fullName, specialtyName: SPECIALTIES[d.specialty as keyof typeof SPECIALTIES]?.name },
    clinicName: c.name,
  })));
});

adminRouter.patch("/appointments/:id", async (req, res) => {
  const d = z.object({ status: z.enum(["BOOKED", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"]).optional(), startAt: z.string().optional() }).parse(req.body);
  const [a] = await db.select().from(appointments).where(eq(appointments.id, Number(req.params.id)));
  if (!a) throw notFound("Қабылдау табылмады");
  const set: Partial<typeof appointments.$inferInsert> = {};
  if (d.status) set.status = d.status;
  if (d.startAt) {
    const s = parseLocal(d.startAt);
    if (!s) throw badRequest("Уақыт форматы қате");
    const [doc] = await db.select().from(doctors).where(eq(doctors.id, a.doctorId));
    set.startAt = s; set.endAt = new Date(s.getTime() + doc.slotMinutes * 60_000);
  }
  await db.update(appointments).set(set).where(eq(appointments.id, a.id));
  const [p] = await db.select().from(patients).where(eq(patients.id, a.patientId));
  await notify(p.userId, "appointment", "Қабылдау әкімші арқылы өзгертілді", d.status ? `Жаңа мәртебе: ${d.status}` : `Жаңа уақыт: ${d.startAt}`, "/patient/appointments");
  res.json({ ok: true });
});

adminRouter.get("/clinics", async (_req, res) => {
  const rows = await db.select({ c: clinics, r: regions }).from(clinics).innerJoin(regions, eq(clinics.regionId, regions.id));
  res.json(rows.map(({ c, r }) => ({ ...c, regionName: r.name })));
});


// ---------------------------------------------------------------- bulk import (CSV)
/**
 * One-time onboarding of a clinic: upload the staff / patient list exported from the clinic's own system.
 *  patients: full_name; email; phone; birth_date; gender
 *  doctors:  full_name; email; phone; specialty; clinic; room; experience
 * A temporary password is generated for every new account and returned ONCE (to hand over); it is stored only as a bcrypt hash.
 * dryRun=true only validates. Saving is all-or-nothing.
 */
const GENDER: Record<string, "male" | "female"> = { male: "male", female: "female", ер: "male", әйел: "female", м: "male", ж: "female", m: "male", f: "female" };
const tempPassword = () => {
  const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ", d = "23456789";
  let s = ""; for (let i = 0; i < 8; i++) s += a[Math.floor(Math.random() * a.length)];
  return s + d[Math.floor(Math.random() * d.length)] + d[Math.floor(Math.random() * d.length)];
};

adminRouter.post("/import", async (req, res) => {
  const d = z.object({ kind: z.enum(["patients", "doctors"]), csv: z.string().min(1, "файл бос").max(2_000_000), dryRun: z.boolean().default(false) }).parse(req.body);
  const { headers, rows } = parseCsv(d.csv);
  const need = d.kind === "patients" ? ["full_name", "email"] : ["full_name", "email", "specialty", "clinic"];
  const missing = need.filter((h) => !headers.includes(h));
  if (missing.length) throw badRequest(`CSV-де бағандар жоқ: ${missing.join(", ")}. Үлгіні жүктеп алыңыз.`);
  if (!rows.length) throw badRequest("CSV-де деректер жолы жоқ");
  if (rows.length > 1000) throw badRequest("Бір реттік жүктеу — 1000 жолға дейін");

  const existing = new Set((await db.select({ e: users.email }).from(users)).map((x) => x.e));
  const allClinics = await db.select().from(clinics);
  const specByName = new Map(SPECIALTY_CODES.map((c) => [SPECIALTIES[c].name.toLowerCase(), c] as const));
  const seen = new Set<string>();
  const errors: { line: number; message: string }[] = [];
  const valid: { line: number; fullName: string; email: string; phone: string | null; extra: Record<string, unknown> }[] = [];

  for (const { line, data } of rows) {
    const email = data.email.toLowerCase();
    const phone = data.phone ? data.phone.replace(/[\s()-]/g, "").replace(/^8(\d{10})$/, "+7$1") : null;
    const p: string[] = [];
    if (data.full_name.length < 3) p.push("аты-жөні тым қысқа");
    if (!z.email().safeParse(email).success) p.push(`email қате: «${data.email}»`);
    else if (existing.has(email)) p.push(`бұл email бұрыннан тіркелген: ${email}`);
    else if (seen.has(email)) p.push(`email файлда қайталанады: ${email}`);
    if (phone && !/^\+7\d{10}$/.test(phone)) p.push(`телефон қате: «${data.phone}» (+7XXXXXXXXXX)`);
    const extra: Record<string, unknown> = {};
    if (d.kind === "patients") {
      if (data.birth_date) { const b = parseCsvDate(data.birth_date); if (!b || b > now()) p.push(`туған күн қате: «${data.birth_date}»`); else extra.birthDate = isoDay(b); }
      if (data.gender) { const g = GENDER[data.gender.toLowerCase()]; if (!g) p.push(`жынысы қате: «${data.gender}»`); else extra.gender = g; }
    } else {
      const spec = (SPECIALTY_CODES as string[]).includes(data.specialty.toLowerCase()) ? data.specialty.toLowerCase() : specByName.get(data.specialty.toLowerCase());
      if (!spec) p.push(`мамандық белгісіз: «${data.specialty}»`); else extra.specialty = spec;
      const c = allClinics.find((x) => String(x.id) === data.clinic || x.name.toLowerCase() === data.clinic.toLowerCase());
      if (!c) p.push(`емхана табылмады: «${data.clinic}»`); else { extra.clinicId = c.id; extra.clinicName = c.name; }
      extra.room = (data.room || "—").slice(0, 16);
      const exp = data.experience ? parseNumber(data.experience) : 1;
      if (exp == null || exp < 0 || exp > 60) p.push(`тәжірибе қате: «${data.experience}»`); else extra.experienceYears = Math.round(exp);
    }
    seen.add(email);
    if (p.length) errors.push({ line, message: p.join("; ") });
    else valid.push({ line, fullName: data.full_name.slice(0, 120), email, phone, extra });
  }
  const summary = { total: rows.length, valid: valid.length, errors, preview: valid.slice(0, 200).map((v) => ({ line: v.line, fullName: v.fullName, email: v.email, ...v.extra })) };
  if (d.dryRun) { res.json({ ...summary, saved: 0, accounts: [] }); return; }
  if (errors.length) { res.status(400).json({ error: `${errors.length} жолда қате бар — ештеңе сақталмады. Түзетіп, қайта жүктеңіз.`, ...summary, saved: 0 }); return; }

  const accounts: { fullName: string; email: string; tempPassword: string }[] = [];
  const prepared = await Promise.all(valid.map(async (v) => { const pw = tempPassword(); return { v, pw, hash: await bcrypt.hash(pw, 10) }; }));
  await db.transaction(async (tx) => {
    for (const { v, pw, hash } of prepared) {
      const [u] = await tx.insert(users).values({ fullName: v.fullName, email: v.email, phone: v.phone, passwordHash: hash, role: d.kind === "patients" ? "PATIENT" : "DOCTOR" }).returning();
      if (d.kind === "patients") await tx.insert(patients).values({ userId: u.id, birthDate: v.extra.birthDate as string | undefined, gender: v.extra.gender as string | undefined });
      else await tx.insert(doctors).values({ userId: u.id, specialty: v.extra.specialty as string, clinicId: v.extra.clinicId as number, room: v.extra.room as string,
        experienceYears: v.extra.experienceYears as number, bio: `${v.extra.experienceYears} жыл тәжірибе.` });
      accounts.push({ fullName: v.fullName, email: v.email, tempPassword: pw });
    }
  });
  await audit(req.user!, "IMPORT_USERS", null, `${d.kind === "patients" ? "пациенттер" : "дәрігерлер"}: ${accounts.length}`);
  res.status(201).json({ ...summary, saved: accounts.length, accounts });
});

// ---------------------------------------------------------------- audit log

adminRouter.get("/audit", async (req, res) => {
  const q = z.object({ action: z.string().max(30).optional(), q: z.string().trim().max(60).optional() }).parse(req.query);
  const actor = alias(users, "actor"), pu = alias(users, "pu");
  const filters: (SQL | undefined)[] = [];
  if (q.action) filters.push(eq(auditLog.action, q.action));
  if (q.q) filters.push(or(ilike(actor.fullName, `%${q.q}%`), ilike(pu.fullName, `%${q.q}%`)));
  const rows = await db.select({ a: auditLog, actorName: actor.fullName, patientName: pu.fullName }).from(auditLog)
    .leftJoin(actor, eq(auditLog.userId, actor.id))
    .leftJoin(patients, eq(auditLog.patientId, patients.id)).leftJoin(pu, eq(patients.userId, pu.id))
    .where(and(...filters)).orderBy(desc(auditLog.id)).limit(300);
  res.json(rows.map(({ a, actorName, patientName }) => ({ id: a.id, role: a.role, action: a.action, actionName: actionName(a.action),
    actorName, patientName, details: a.details, createdAt: localIso(a.createdAt) })));
});
