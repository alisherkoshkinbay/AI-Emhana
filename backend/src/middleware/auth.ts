/** JWT authentication + role-based access control (RBAC). */
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { config } from "../config.js";
import { db } from "../db/client.js";
import { doctors, patients, users } from "../db/schema.js";
import { forbidden, unauthorized } from "../lib/errors.js";

export type Role = "PATIENT" | "DOCTOR" | "ADMIN" | "LAB";
export interface AuthUser {
  id: number;
  role: Role;
  fullName: string;
  email: string;
  patientId: number | null;
  doctorId: number | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { user?: AuthUser } }
}

export const signToken = (userId: number, role: Role) =>
  jwt.sign({ sub: String(userId), role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn } as jwt.SignOptions);

export async function loadAuthUser(userId: number): Promise<AuthUser | null> {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u || !u.isActive) return null;
  const [p] = await db.select({ id: patients.id }).from(patients).where(eq(patients.userId, u.id));
  const [d] = await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, u.id));
  return { id: u.id, role: u.role, fullName: u.fullName, email: u.email, patientId: p?.id ?? null, doctorId: d?.id ?? null };
}

/** Requires a valid "Authorization: Bearer <token>" header. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return next(unauthorized());
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { sub: string };
    const user = await loadAuthUser(Number(payload.sub));
    if (!user) return next(unauthorized("Аккаунт табылмады немесе бұғатталған"));
    req.user = user;
    next();
  } catch {
    next(unauthorized("Сессия мерзімі бітті, қайта кіріңіз"));
  }
}

/** Usage: router.get("/x", requireAuth, requireRole("ADMIN"), handler) */
export const requireRole = (...roles: Role[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user || !roles.includes(req.user.role)) return next(forbidden());
  next();
};
