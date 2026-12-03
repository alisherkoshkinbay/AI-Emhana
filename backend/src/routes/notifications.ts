import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { notifications } from "../db/schema.js";
import { notFound } from "../lib/errors.js";
import { localIso } from "../lib/time.js";
import { requireAuth } from "../middleware/auth.js";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get("/", async (req, res) => {
  const rows = await db.select().from(notifications).where(eq(notifications.userId, req.user!.id))
    .orderBy(desc(notifications.createdAt)).limit(50);
  res.json({ items: rows.map((n) => ({ ...n, createdAt: localIso(n.createdAt) })), unread: rows.filter((n) => !n.isRead).length });
});

notificationsRouter.post("/read-all", async (req, res) => {
  await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, req.user!.id));
  res.json({ ok: true });
});

notificationsRouter.post("/:id/read", async (req, res) => {
  const [n] = await db.update(notifications).set({ isRead: true })
    .where(and(eq(notifications.id, Number(req.params.id)), eq(notifications.userId, req.user!.id))).returning();
  if (!n) throw notFound("Хабарлама табылмады");
  res.json({ ok: true });
});
