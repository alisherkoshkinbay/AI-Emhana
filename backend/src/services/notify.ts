import { db } from "../db/client.js";
import { notifications } from "../db/schema.js";

type Kind = "appointment" | "record" | "lab" | "system";

/** Creates an in-app notification. Called by other services (booking, records, labs). */
export async function notify(userId: number, type: Kind, title: string, body = "", link?: string) {
  await db.insert(notifications).values({ userId, type, title, body, link });
}
