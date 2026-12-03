/** Distance and "nearest vs earliest" comparison of clinics around the patient. */
import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { clinics, doctors, users } from "../db/schema.js";
import { now } from "../lib/time.js";
import { nextFreeSlot } from "./booking.js";

export const SEARCH_RADIUS_KM = 60;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371, rad = (x: number) => (x * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export interface Option {
  doctorId: number; doctorName: string; specialty: string; clinicName: string; clinicAddress: string;
  lat: number; lon: number; distanceKm: number; nextFree: Date | null; waitHours: number | null;
}

/** Score = waiting hours + 2 h per km: a clinic 5 km further wins only if it saves > 10 h of waiting. */
export async function compareClinics(specialty: string, lat: number, lon: number) {
  const rows = await db.select({ d: doctors, c: clinics, name: users.fullName })
    .from(doctors).innerJoin(clinics, eq(doctors.clinicId, clinics.id)).innerJoin(users, eq(doctors.userId, users.id))
    .where(eq(doctors.specialty, specialty));
  let opts: Option[] = [];
  for (const { d, c, name } of rows) {
    const dist = haversineKm(lat, lon, c.lat, c.lon);
    const nf = await nextFreeSlot(d, 14);
    opts.push({
      doctorId: d.id, doctorName: name, specialty: d.specialty, clinicName: c.name, clinicAddress: c.address,
      lat: c.lat, lon: c.lon, distanceKm: Math.round(dist * 10) / 10, nextFree: nf,
      waitHours: nf ? Math.max(0, (nf.getTime() - now().getTime()) / 3_600_000) : null,
    });
  }
  const inArea = opts.filter((o) => o.distanceKm <= SEARCH_RADIUS_KM);
  const outOfArea = inArea.length === 0;
  opts = outOfArea ? opts.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 3) : inArea;
  const available = opts.filter((o) => o.nextFree);
  const ranked = [...available].sort((a, b) => a.waitHours! + 2 * a.distanceKm - (b.waitHours! + 2 * b.distanceKm));
  const nearest = [...available].sort((a, b) => a.distanceKm - b.distanceKm)[0] ?? null;
  const earliest = [...available].sort((a, b) => a.nextFree!.getTime() - b.nextFree!.getTime() || a.distanceKm - b.distanceKm)[0] ?? null;
  let daysSaved: number | null = null;
  if (!outOfArea && nearest && earliest && nearest !== earliest) {
    const d = (nearest.nextFree!.getTime() - earliest.nextFree!.getTime()) / 86_400_000;
    daysSaved = d >= 0.5 ? Math.round(d * 10) / 10 : null;
  }
  return { options: ranked.slice(0, 6), nearestId: nearest?.doctorId ?? null, earliestId: earliest?.doctorId ?? null, daysSaved, outOfArea };
}
