import { Router } from "express";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client.js";
import { patients, users } from "../db/schema.js";
import { conflict, unauthorized } from "../lib/errors.js";
import { loadAuthUser, requireAuth, signToken } from "../middleware/auth.js";
import { notify } from "../services/notify.js";

export const authRouter = Router();

export const passwordSchema = z.string().min(8, "кемінде 8 таңба").max(128)
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), "кемінде бір әріп және бір сан болуы керек");
export const phoneSchema = z.string().regex(/^\+?7\d{10}$/, "+77001234567 форматында").optional().or(z.literal("").transform(() => undefined));

const registerSchema = z.object({
  fullName: z.string().trim().min(3, "тым қысқа").max(120),
  email: z.email("email қате").transform((v) => v.toLowerCase()),
  password: passwordSchema,
  phone: phoneSchema,
  birthDate: z.iso.date("күн форматы ЖЖЖЖ-АА-КК").optional(),
  gender: z.enum(["male", "female"]).optional(),
});

authRouter.post("/register", async (req, res) => {
  const data = registerSchema.parse(req.body);
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, data.email));
  if (exists) throw conflict("Бұл email тіркелген");
  // Public registration always creates a PATIENT: roles can't be self-assigned.
  const [u] = await db.insert(users).values({
    email: data.email, fullName: data.fullName, phone: data.phone,
    passwordHash: await bcrypt.hash(data.password, 10), role: "PATIENT",
  }).returning();
  await db.insert(patients).values({ userId: u.id, birthDate: data.birthDate, gender: data.gender });
  await notify(u.id, "system", "AI Емханаға қош келдіңіз!", "Профиліңізді толтырып, дәрігерге онлайн жазыла аласыз.", "/patient/profile");
  res.status(201).json({ token: signToken(u.id, u.role), user: await loadAuthUser(u.id) });
});

const loginSchema = z.object({ email: z.string().trim().toLowerCase(), password: z.string().min(1) });

authRouter.post("/login", async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const [u] = await db.select().from(users).where(eq(users.email, email));
  // Same message for "no user" and "wrong password": doesn't reveal which emails exist.
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) throw unauthorized("Email немесе құпиясөз қате");
  if (!u.isActive) throw unauthorized("Аккаунт бұғатталған. Әкімшіге хабарласыңыз.");
  res.json({ token: signToken(u.id, u.role), user: await loadAuthUser(u.id) });
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json(req.user);
});
