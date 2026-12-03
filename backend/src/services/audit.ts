/** Audit trail: every view or change of someone's medical data is written here. */
import { db } from "../db/client.js";
import { auditLog } from "../db/schema.js";
import type { Role } from "../middleware/auth.js";

export type AuditAction = "VIEW_CARD" | "ADD_RECORD" | "ADD_LAB" | "IMPORT_LABS" | "IMPORT_USERS" | "CHANGE_STATUS";

export async function audit(user: { id: number; role: Role }, action: AuditAction, patientId: number | null, details = "") {
  await db.insert(auditLog).values({ userId: user.id, role: user.role, action, patientId, details: details.slice(0, 500) });
}

const ACTION_NAME: Record<string, string> = {
  VIEW_CARD: "Медициналық картаны ашты", ADD_RECORD: "Жазба/қорытынды қосты", ADD_LAB: "Талдау нәтижесін енгізді",
  IMPORT_LABS: "Нәтижелерді файлмен жүктеді", IMPORT_USERS: "Аккаунттарды файлмен жүктеді", CHANGE_STATUS: "Мәртебені өзгертті",
};
export const actionName = (a: string) => ACTION_NAME[a] ?? a;
