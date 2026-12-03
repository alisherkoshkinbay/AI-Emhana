/** Appointment slots and booking rules. */
import { and, eq, gte, inArray, lt, ne } from "drizzle-orm";
import { db } from "../db/client.js";
import { appointments, doctors, type Doctor } from "../db/schema.js";
import { badRequest, conflict, isUniqueViolation, notFound } from "../lib/errors.js";
import { addDays, addMinutes, now, startOfDay } from "../lib/time.js";

export const ACTIVE = ["BOOKED", "CONFIRMED"] as const;
export const MAX_DAYS_AHEAD = 30;
const LUNCH_HOUR = 13;

/** All slot start times of a working day (lunch 13:00–14:00, Sunday closed). */
export function daySlots(doctor: Doctor, day: Date): Date[] {
  if (day.getDay() === 0) return [];
  const out: Date[] = [];
  let cur = startOfDay(day); cur.setHours(doctor.workStartHour);
  const end = startOfDay(day); end.setHours(doctor.workEndHour);
  while (addMinutes(cur, doctor.slotMinutes) <= end) {
    if (cur.getHours() !== LUNCH_HOUR) out.push(cur);
    cur = addMinutes(cur, doctor.slotMinutes);
  }
  return out;
}

export async function freeSlots(doctor: Doctor, day: Date): Promise<Date[]> {
  const from = startOfDay(day), to = addDays(from, 1);
  const taken = await db.select({ startAt: appointments.startAt }).from(appointments).where(and(
    eq(appointments.doctorId, doctor.id), gte(appointments.startAt, from), lt(appointments.startAt, to),
    inArray(appointments.status, [...ACTIVE]),
  ));
  const busy = new Set(taken.map((t) => t.startAt.getTime()));
  const current = now();
  return daySlots(doctor, day).filter((s) => !busy.has(s.getTime()) && s > current);
}

export async function nextFreeSlot(doctor: Doctor, days = 14): Promise<Date | null> {
  const today = startOfDay(now());
  for (let i = 0; i < days; i++) {
    const slots = await freeSlots(doctor, addDays(today, i));
    if (slots.length) return slots[0];
  }
  return null;
}

export async function getDoctor(id: number) {
  const [d] = await db.select().from(doctors).where(eq(doctors.id, id));
  if (!d) throw notFound("Дәрігер табылмады");
  return d;
}

/** Validates the time against the doctor's schedule and the patient's other visits. */
export async function validateSlot(doctor: Doctor, startAt: Date, patientId: number, ignoreAppointmentId?: number) {
  if (startAt <= now()) throw badRequest("Өткен уақытқа жазылуға болмайды");
  if (startAt > addDays(startOfDay(now()), MAX_DAYS_AHEAD + 1)) throw badRequest(`Тек ${MAX_DAYS_AHEAD} күн алдын ала жазылуға болады`);
  if (!daySlots(doctor, startAt).some((s) => s.getTime() === startAt.getTime()))
    throw badRequest("Бұл уақыт дәрігердің кестесінде жоқ");
  const endAt = addMinutes(startAt, doctor.slotMinutes);
  const clash = await db.select({ id: appointments.id }).from(appointments).where(and(
    eq(appointments.patientId, patientId), inArray(appointments.status, [...ACTIVE]),
    lt(appointments.startAt, endAt), gte(appointments.endAt, addMinutes(startAt, 1)),
    ...(ignoreAppointmentId ? [ne(appointments.id, ignoreAppointmentId)] : []),
  ));
  if (clash.length) throw conflict("Бұл уақытта сізде басқа қабылдау бар");
  return endAt;
}

/** Insert; the partial UNIQUE index stops two people taking the same slot at the same moment. */
export async function insertAppointment(v: typeof appointments.$inferInsert) {
  try {
    const [a] = await db.insert(appointments).values(v).returning();
    return a;
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict("Бұл уақытты біреу жаңа ғана алып қойды, басқасын таңдаңыз");
    throw e;
  }
}
