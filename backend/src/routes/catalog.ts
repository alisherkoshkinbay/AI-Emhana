/** Public reference data: specialties, regions, clinics, doctors, free slots, triage. */
import { warm } from "../services/ml-client.js";
import { Router } from "express";
import { and, eq, ilike, or, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client.js";
import { clinics, doctors, regions, users } from "../db/schema.js";
import { badRequest } from "../lib/errors.js";
import { SPECIALTIES, SPECIALTY_CODES } from "../lib/catalog.js";
import { localIso, parseLocal } from "../lib/time.js";
import { freeSlots, getDoctor, nextFreeSlot } from "../services/booking.js";
import { compareClinics, haversineKm } from "../services/geo.js";
import { triage } from "../services/triage.js";

export const catalogRouter = Router();

catalogRouter.get("/specialties", (_req, res) => {
  res.json(SPECIALTY_CODES.map((code) => ({ code, ...SPECIALTIES[code] })));
});

catalogRouter.get("/regions", async (_req, res) => {
  res.json(await db.select().from(regions).orderBy(regions.id));
});

catalogRouter.get("/clinics", async (req, res) => {
  const region = typeof req.query.region === "string" ? req.query.region : undefined;
  const rows = await db.select({ c: clinics, r: regions }).from(clinics).innerJoin(regions, eq(clinics.regionId, regions.id))
    .where(region ? eq(regions.code, region) : undefined);
  res.json(rows.map(({ c, r }) => ({ ...c, regionCode: r.code, regionName: r.name })));
});

export async function doctorCards(where?: SQL) {
  const rows = await db.select({ d: doctors, u: users, c: clinics, r: regions })
    .from(doctors).innerJoin(users, eq(doctors.userId, users.id))
    .innerJoin(clinics, eq(doctors.clinicId, clinics.id)).innerJoin(regions, eq(clinics.regionId, regions.id))
    .where(and(eq(users.isActive, true), where)).orderBy(users.fullName);
  return Promise.all(rows.map(async ({ d, u, c, r }) => {
    const nf = await nextFreeSlot(d, 14);
    return {
      id: d.id, fullName: u.fullName, specialty: d.specialty, specialtyName: SPECIALTIES[d.specialty as keyof typeof SPECIALTIES]?.name ?? d.specialty,
      room: d.room, experienceYears: d.experienceYears, bio: d.bio, slotMinutes: d.slotMinutes,
      clinic: { id: c.id, name: c.name, address: c.address, lat: c.lat, lon: c.lon, regionCode: r.code, regionName: r.name },
      nextFreeSlot: nf ? localIso(nf) : null,
    };
  }));
}

/**
 * Clinics nearest to a point, with the earliest free slot (optionally for one specialty).
 * GET /api/clinics/nearby?lat=43.25&lon=76.92&specialty=therapy&limit=10
 */
catalogRouter.get("/clinics/nearby", async (req, res) => {
  const q = z.object({
    lat: z.coerce.number().min(40).max(56),
    lon: z.coerce.number().min(46).max(88),
    specialty: z.enum(SPECIALTY_CODES as [string, ...string[]]).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(12),
    radius: z.coerce.number().min(1).max(500).default(30),   // km; if nothing inside, the 3 nearest are returned
  }).parse(req.query);
  const rows = await db.select({ c: clinics, r: regions }).from(clinics).innerJoin(regions, eq(clinics.regionId, regions.id));
  const docs = await db.select({ d: doctors, name: users.fullName }).from(doctors)
    .innerJoin(users, eq(doctors.userId, users.id)).where(eq(users.isActive, true));
  const near = rows
    .map(({ c, r }) => ({ c, r, km: haversineKm(q.lat, q.lon, c.lat, c.lon) }))
    .sort((a, b) => a.km - b.km)
    .filter((x, i) => x.km <= q.radius || i < 3)
    .slice(0, q.limit);
  const out = [];
  for (const { c, r, km } of near) {
    const here = docs.filter((x) => x.d.clinicId === c.id);
    const matching = q.specialty ? here.filter((x) => x.d.specialty === q.specialty) : here;
    let best: { at: Date; doctorId: number; doctorName: string; specialty: string } | null = null;
    for (const { d, name } of matching) {
      const nf = await nextFreeSlot(d, 14);
      if (nf && (!best || nf < best.at)) best = { at: nf, doctorId: d.id, doctorName: name, specialty: d.specialty };
    }
    out.push({
      id: c.id, name: c.name, address: c.address, district: c.district, kind: c.kind, phone: c.phone, hours: c.hours,
      lat: c.lat, lon: c.lon, regionCode: r.code, regionName: r.name,
      distanceKm: Math.round(km * 10) / 10,
      specialties: [...new Set(here.map((x) => x.d.specialty))],
      doctorsCount: here.length, hasSpecialty: matching.length > 0,
      nextFree: best ? { at: localIso(best.at), doctorId: best.doctorId, doctorName: best.doctorName, specialty: best.specialty,
        specialtyName: SPECIALTIES[best.specialty as keyof typeof SPECIALTIES]?.name ?? best.specialty } : null,
    });
  }
  res.json(out);
});

/** Search and filter: ?q=name&specialty=ent&region=astana */
catalogRouter.get("/doctors", async (req, res) => {
  const q = z.object({
    q: z.string().trim().max(60).optional(),
    specialty: z.enum(SPECIALTY_CODES as [string, ...string[]]).optional(),
    region: z.string().max(32).optional(),
  }).parse(req.query);
  const filters: (SQL | undefined)[] = [];
  if (q.specialty) filters.push(eq(doctors.specialty, q.specialty));
  if (q.region) filters.push(eq(regions.code, q.region));
  if (q.q) filters.push(or(ilike(users.fullName, `%${q.q}%`), ilike(clinics.name, `%${q.q}%`)));
  res.json(await doctorCards(and(...filters)));
});

catalogRouter.get("/doctors/:id/slots", async (req, res) => {
  const doctor = await getDoctor(Number(req.params.id));
  const day = parseLocal(String(req.query.date ?? ""));
  if (!day) throw badRequest("date параметрі қажет: ЖЖЖЖ-АА-КК");
  res.json({ doctorId: doctor.id, date: req.query.date, slots: (await freeSlots(doctor, day)).map(localIso) });
});

/** Public AI triage with location: where to go + clinic comparison. */
catalogRouter.post("/triage", async (req, res) => {
  const body = z.object({
    symptoms: z.string().trim().min(3).max(1000).refine((s) => (s.match(/\p{L}/gu)?.length ?? 0) >= 3, "белгілерді сөзбен сипаттаңыз"),
    age: z.number().int().min(0).max(120).optional(),
    regionCode: z.string().max(32).optional(),
    lat: z.number().min(40).max(56).optional(),
    lon: z.number().min(46).max(88).optional(),
  }).parse(req.body);
  await warm([body.symptoms]);
  const result = triage(body.symptoms, body.age);
  let lat = body.lat, lon = body.lon, regionName: string | null = null, source = "gps";
  const all = await db.select().from(regions);
  if (lat == null || lon == null) {
    const r = all.find((x) => x.code === (body.regionCode ?? "astana")) ?? all[0];
    if (r) { lat = r.lat; lon = r.lon; regionName = r.name; }
    source = "region";
  } else {
    regionName = all.sort((a, b) => haversineKm(lat!, lon!, a.lat, a.lon) - haversineKm(lat!, lon!, b.lat, b.lon))[0]?.name ?? null;
  }
  const route = result.urgency === "RED" ? "call_103"
    : result.urgency === "ORANGE" && result.specialty === "traumatology" ? "trauma"
    : result.urgency === "ORANGE" ? "today" : "book";
  const cmp = lat != null && lon != null && route !== "call_103"
    ? await compareClinics(result.specialty, lat, lon)
    : { options: [], nearestId: null, earliestId: null, daysSaved: null, outOfArea: false };
  res.json({
    ...result, route, location: { lat, lon, regionName, source },
    ...cmp, options: cmp.options.map((o) => ({ ...o, nextFree: o.nextFree ? localIso(o.nextFree) : null })),
  });
});
