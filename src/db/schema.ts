import { sql } from "drizzle-orm";
import { blob, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
  integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`);

export const promotions = sqliteTable(
  "promotions",
  {
    id: id(),
    name: text("name").notNull(),
    faculty: text("faculty").notNull().default(""),
    year: text("year").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("promotions_name_year").on(t.name, t.year)],
);

/** Les seuls comptes : admin, profs et CP. Les étudiants n'en ont pas. */
export const users = sqliteTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    /** Téléphone ou e-mail, sous sa forme normalisée. */
    login: text("login").notNull().unique(),
    role: text("role", { enum: ["admin", "prof", "cp"] }).notNull(),
    passwordHash: text("password_hash").notNull(),
    mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(true),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    /** Promotion dont ce compte est le CP. */
    promotionId: text("promotion_id").references(() => promotions.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("users_promotion").on(t.promotionId)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

export const loginFailures = sqliteTable(
  "login_failures",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    login: text("login").notNull(),
    at: integer("at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("login_failures_login").on(t.login, t.at)],
);

export const courses = sqliteTable(
  "courses",
  {
    id: id(),
    name: text("name").notNull(),
    promotionId: text("promotion_id").notNull().references(() => promotions.id),
    profId: text("prof_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("courses_name_promotion").on(t.promotionId, t.name),
    index("courses_prof").on(t.profId),
  ],
);

export const students = sqliteTable(
  "students",
  {
    id: id(),
    matricule: text("matricule").notNull().unique(),
    name: text("name").notNull(),
    /** Nom sans accents ni majuscules, pour la recherche et le tri. */
    searchName: text("search_name").notNull(),
    promotionId: text("promotion_id").notNull().references(() => promotions.id),
    /** Contenu du QR Code : un code au hasard, sans aucune donnée personnelle. */
    qrToken: text("qr_token").notNull().unique(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("students_promotion").on(t.promotionId, t.searchName)],
);

/** Photo carrée en JPEG, réduite avant l'envoi. */
export const studentPhotos = sqliteTable("student_photos", {
  studentId: text("student_id").primaryKey().references(() => students.id, { onDelete: "cascade" }),
  jpeg: blob("jpeg", { mode: "buffer" }).notNull(),
  /** Change à chaque nouvelle photo, pour que les téléphones la rechargent. */
  version: integer("version").notNull(),
});

/** Une seule séance par cours et par jour. */
export const attendanceSessions = sqliteTable(
  "attendance_sessions",
  {
    id: id(),
    courseId: text("course_id").notNull().references(() => courses.id),
    /** AAAA-MM-JJ, heure locale. */
    day: text("day").notNull(),
    openedAt: integer("opened_at").notNull(),
    openedBy: text("opened_by").references(() => users.id, { onDelete: "set null" }),
    closedAt: integer("closed_at"),
    closedBy: text("closed_by").references(() => users.id, { onDelete: "set null" }),
    /** Fermée toute seule à minuit. */
    closedAuto: integer("closed_auto", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("attendance_sessions_course_day").on(t.courseId, t.day), index("attendance_sessions_day").on(t.day)],
);

/** Pendant la séance : les étudiants enregistrés. À la clôture : toute la promotion. */
export const attendances = sqliteTable(
  "attendances",
  {
    sessionId: text("session_id").notNull().references(() => attendanceSessions.id, { onDelete: "cascade" }),
    studentId: text("student_id").notNull().references(() => students.id),
    present: integer("present", { mode: "boolean" }).notNull(),
    /** Moment du scan sur le téléphone, en millisecondes. */
    at: integer("at").notNull(),
    method: text("method", { enum: ["qr", "manuel", "correction", "cloture"] }).notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    receivedAt: integer("received_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.studentId] }), index("attendances_student").on(t.studentId, t.sessionId, t.present), index("attendances_session").on(t.sessionId, t.present)],
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: createdAt(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    detail: text("detail").notNull().default(""),
  },
  (t) => [index("audit_logs_at").on(t.at)],
);

export type User = typeof users.$inferSelect;
export type Promotion = typeof promotions.$inferSelect;
