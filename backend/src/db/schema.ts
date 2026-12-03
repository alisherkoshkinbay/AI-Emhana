/**
 * Database schema (Drizzle ORM, PostgreSQL).
 *
 *  regions 1─N clinics 1─N doctors
 *  users 1─1 patients | users 1─1 doctors
 *  patients 1─N appointments N─1 doctors
 *  patients 1─N medical_records N─1 doctors   (record may belong to an appointment)
 *  patients 1─N lab_results N─1 doctors
 *  users 1─N notifications
 *  users 1─N ai_messages (assistant chat history)
 *  users 1─N audit_log   (who opened / changed whose medical data)
 */
import { sql } from "drizzle-orm";
import {
  boolean, date, index, integer, pgEnum, pgTable, real, serial, text, timestamp, uniqueIndex, varchar,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["PATIENT", "DOCTOR", "ADMIN", "LAB"]);
export const apptStatusEnum = pgEnum("appointment_status", [
  "BOOKED", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW",
]);
export const urgencyEnum = pgEnum("urgency", ["RED", "ORANGE", "YELLOW", "GREEN"]);
export const labStatusEnum = pgEnum("lab_status", ["NORMAL", "LOW", "HIGH"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 160 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("PATIENT"),
  fullName: varchar("full_name", { length: 120 }).notNull(),
  phone: varchar("phone", { length: 20 }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const regions = pgTable("regions", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  centerCity: varchar("center_city", { length: 60 }).notNull(),
  lat: real("lat").notNull(),
  lon: real("lon").notNull(),
});

export const clinics = pgTable("clinics", {
  id: serial("id").primaryKey(),
  regionId: integer("region_id").notNull().references(() => regions.id),
  name: varchar("name", { length: 120 }).notNull(),
  address: varchar("address", { length: 200 }).notNull(),
  lat: real("lat").notNull(),
  lon: real("lon").notNull(),
  kind: varchar("kind", { length: 20 }).notNull().default("clinic"), // clinic | hospital | trauma
  district: varchar("district", { length: 80 }).notNull().default(""),
  phone: varchar("phone", { length: 20 }).notNull().default(""),
  hours: varchar("hours", { length: 60 }).notNull().default("Дс–Жм 08:00–20:00"),
});

export const patients = pgTable("patients", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  birthDate: date("birth_date"),
  gender: varchar("gender", { length: 10 }),          // "male" | "female"
  bloodType: varchar("blood_type", { length: 8 }),
  allergies: text("allergies").notNull().default(""),
  chronicConditions: text("chronic_conditions").notNull().default(""),
  regionId: integer("region_id").references(() => regions.id),
  address: varchar("address", { length: 200 }).notNull().default(""),
});

export const doctors = pgTable("doctors", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  specialty: varchar("specialty", { length: 40 }).notNull(),   // code, see lib/specialties.ts
  clinicId: integer("clinic_id").notNull().references(() => clinics.id),
  room: varchar("room", { length: 16 }).notNull(),
  experienceYears: integer("experience_years").notNull().default(1),
  bio: text("bio").notNull().default(""),
  slotMinutes: integer("slot_minutes").notNull().default(20),
  workStartHour: integer("work_start_hour").notNull().default(9),
  workEndHour: integer("work_end_hour").notNull().default(18),
}, (t) => [index("doctors_specialty_idx").on(t.specialty)]);

export const appointments = pgTable("appointments", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  doctorId: integer("doctor_id").notNull().references(() => doctors.id, { onDelete: "cascade" }),
  startAt: timestamp("start_at").notNull(),
  endAt: timestamp("end_at").notNull(),
  status: apptStatusEnum("status").notNull().default("BOOKED"),
  reason: text("reason").notNull().default(""),
  urgency: urgencyEnum("urgency").notNull().default("GREEN"),
  cancelReason: text("cancel_reason"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  // The DATABASE guarantees no double booking: only one ACTIVE appointment per doctor per slot.
  // Cancelled rows are outside the partial index, so the slot becomes free again.
  uniqueIndex("appointments_doctor_slot_active").on(t.doctorId, t.startAt)
    .where(sql`${t.status} in ('BOOKED', 'CONFIRMED')`),
  index("appointments_patient_idx").on(t.patientId),
  index("appointments_start_idx").on(t.startAt),
]);

export const medicalRecords = pgTable("medical_records", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  doctorId: integer("doctor_id").notNull().references(() => doctors.id),
  appointmentId: integer("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
  complaints: text("complaints").notNull().default(""),
  diagnosis: varchar("diagnosis", { length: 255 }).notNull(),
  conclusion: text("conclusion").notNull().default(""),
  prescription: text("prescription").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("records_patient_idx").on(t.patientId)]);

export const labResults = pgTable("lab_results", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  doctorId: integer("doctor_id").references(() => doctors.id),
  testCode: varchar("test_code", { length: 40 }).notNull(),     // e.g. "HGB"
  testName: varchar("test_name", { length: 120 }).notNull(),    // "Гемоглобин"
  value: real("value").notNull(),
  unit: varchar("unit", { length: 20 }).notNull(),
  refMin: real("ref_min").notNull(),
  refMax: real("ref_max").notNull(),
  status: labStatusEnum("status").notNull(),
  note: text("note").notNull().default(""),
  takenAt: timestamp("taken_at").notNull().defaultNow(),
  source: varchar("source", { length: 12 }).notNull().default("doctor"),   // doctor | lab | import
  enteredBy: integer("entered_by").references(() => users.id, { onDelete: "set null" }),
}, (t) => [index("labs_patient_idx").on(t.patientId)]);

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 30 }).notNull(),   // appointment | record | lab | system
  title: varchar("title", { length: 160 }).notNull(),
  body: text("body").notNull().default(""),
  link: varchar("link", { length: 200 }),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("notifications_user_idx").on(t.userId)]);

export const aiMessages = pgTable("ai_messages", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 10 }).notNull(),      // "user" | "assistant"
  content: text("content").notNull(),
  meta: text("meta"),                                   // JSON: urgency, specialty...
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Who opened or changed whose medical data, and when. Never deleted by the application. */
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  role: roleEnum("role").notNull(),
  action: varchar("action", { length: 40 }).notNull(),   // VIEW_CARD | ADD_RECORD | ADD_LAB | IMPORT_LABS | IMPORT_USERS | ...
  patientId: integer("patient_id").references(() => patients.id, { onDelete: "cascade" }),
  details: text("details").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("audit_patient_idx").on(t.patientId), index("audit_created_idx").on(t.createdAt)]);

export type User = typeof users.$inferSelect;
export type Patient = typeof patients.$inferSelect;
export type Doctor = typeof doctors.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
