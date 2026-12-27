import { and, asc, count, countDistinct, desc, eq, gte, inArray, isNotNull, isNull, lte, max, notInArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "../db";
import { attendances, attendanceSessions as sessions, courses, promotions, students, users } from "../db/schema";

/** Les taux ne comptent que les séances clôturées : avant, personne n'est encore absent. */
const closed = isNotNull(sessions.closedAt);
const presents = sql<number>`coalesce(sum(${attendances.present}), 0)`;

/** Séances, de la plus récente à la plus ancienne, avec le nombre de présents. */
export function sessionRows(where?: SQL, page?: { limit: number; offset: number }) {
  const order = [desc(sessions.day), desc(sessions.openedAt), asc(sessions.id)];
  // Les présences ne sont comptées que pour les séances affichées.
  const only = page
    ? inArray(sessions.id, db().select({ id: sessions.id }).from(sessions).where(where).orderBy(...order).limit(page.limit).offset(page.offset).all().map((r) => r.id))
    : where;
  return db()
    .select({
      id: sessions.id,
      courseId: sessions.courseId,
      course: courses.name,
      promotionId: courses.promotionId,
      promotion: promotions.name,
      day: sessions.day,
      openedAt: sessions.openedAt,
      closedAt: sessions.closedAt,
      auto: sessions.closedAuto,
      byId: sessions.openedBy,
      by: users.name,
      role: users.role,
      present: presents,
      marked: count(attendances.studentId),
      roster: sql<number>`(select count(*) from ${students} where ${students.promotionId} = ${courses.promotionId} and ${students.active} = 1)`,
    })
    .from(sessions)
    .innerJoin(courses, eq(courses.id, sessions.courseId))
    .innerJoin(promotions, eq(promotions.id, courses.promotionId))
    .leftJoin(users, eq(users.id, sessions.openedBy))
    .leftJoin(attendances, eq(attendances.sessionId, sessions.id))
    .where(only)
    .groupBy(sessions.id)
    .orderBy(...order)
    .all()
    .map(({ marked, roster, ...r }) => ({ ...r, total: r.closedAt ? marked : Math.max(roster, marked) }));
}
export type SessionRow = ReturnType<typeof sessionRows>[number];

/** Avec `me`, version courte pour le téléphone. */
export function takenBy(s: Pick<SessionRow, "byId" | "by" | "role">, me?: string) {
  if (!s.by) return "un compte supprimé";
  if (me) return s.byId === me ? "vous" : s.role === "cp" ? "le CP" : s.by;
  return s.role === "cp" ? `CP ${s.by}` : s.by;
}

export const sessionCount = (where?: SQL) => db().select({ n: count() }).from(sessions).where(where).get()!.n;
/** Dernier jour avec une séance, avant ce jour. */
export const lastDay = (before: string) => db().select({ d: max(sessions.day) }).from(sessions).where(sql`${sessions.day} < ${before}`).get()!.d;

export type Rate = { present: number; total: number };

export function dayRates(from: string, to: string) {
  return new Map<string, Rate>(
    db()
      .select({ day: sessions.day, present: presents, total: count() })
      .from(sessions)
      .innerJoin(attendances, eq(attendances.sessionId, sessions.id))
      .where(and(closed, gte(sessions.day, from), lte(sessions.day, to)))
      .groupBy(sessions.day)
      .all()
      .map(({ day, ...r }) => [day, r]),
  );
}

export function courseRates() {
  return new Map(
    db()
      .select({ id: sessions.courseId, sessions: countDistinct(sessions.id), present: presents, total: count() })
      .from(sessions)
      .innerJoin(attendances, eq(attendances.sessionId, sessions.id))
      .where(closed)
      .groupBy(sessions.courseId)
      .all()
      .map(({ id, ...r }) => [id, r]),
  );
}

/** Présences de chaque étudiant dans ces cours. */
export function studentRates(courseIds: string[]): Record<string, [present: number, total: number]> {
  if (!courseIds.length) return {};
  return Object.fromEntries(
    db()
      .select({ id: attendances.studentId, present: presents, total: count() })
      .from(attendances)
      .innerJoin(sessions, eq(sessions.id, attendances.sessionId))
      .where(and(closed, inArray(sessions.courseId, courseIds)))
      .groupBy(attendances.studentId)
      .orderBy(asc(attendances.studentId))
      .all()
      .map((r) => [r.id, [r.present, r.total]]),
  );
}

/** Étudiants actifs avec le plus d'absences, à partir de trois. */
export function mostAbsent(limit: number) {
  const open = db().select({ id: sessions.id }).from(sessions).where(isNull(sessions.closedAt));
  // Le compte se fait d'abord sur les présences seules : c'est la plus grosse table.
  const missed = db()
    .select({ id: attendances.studentId, absences: sql<number>`count(*) - sum(${attendances.present})`.as("absences"), total: count().as("total") })
    .from(attendances)
    .where(notInArray(attendances.sessionId, open))
    .groupBy(attendances.studentId)
    .having(sql`count(*) - sum(${attendances.present}) >= 3`)
    .as("missed");
  return db()
    .select({ id: students.id, name: students.name, promotion: promotions.name, absences: missed.absences, total: missed.total })
    .from(missed)
    .innerJoin(students, eq(students.id, missed.id))
    .innerJoin(promotions, eq(promotions.id, students.promotionId))
    .where(eq(students.active, true))
    .orderBy(desc(missed.absences), asc(students.searchName))
    .limit(limit)
    .all();
}

/** Cours par cours, les séances d'un étudiant. */
export function studentHistory(studentId: string) {
  const rows = db()
    .select({ courseId: courses.id, course: courses.name, day: sessions.day, present: attendances.present })
    .from(attendances)
    .innerJoin(sessions, eq(sessions.id, attendances.sessionId))
    .innerJoin(courses, eq(courses.id, sessions.courseId))
    .where(and(closed, eq(attendances.studentId, studentId)))
    .orderBy(asc(courses.name), desc(sessions.day))
    .all();
  const out = new Map<string, { id: string; course: string; present: number; total: number; absent: string[] }>();
  for (const r of rows) {
    const c = out.get(r.courseId) ?? { id: r.courseId, course: r.course, present: 0, total: 0, absent: [] };
    c.total++;
    if (r.present) c.present++;
    else c.absent.push(r.day);
    out.set(r.courseId, c);
  }
  return [...out.values()];
}

/** Une séance avec tous ses étudiants. */
export function sessionBook(where: SQL) {
  const session = sessionRows(where)[0];
  if (!session) return null;
  const rows = db()
    .select({ id: students.id, name: students.name, matricule: students.matricule, present: attendances.present, at: attendances.at, method: attendances.method, by: users.name })
    .from(attendances)
    .innerJoin(students, eq(students.id, attendances.studentId))
    .leftJoin(users, eq(users.id, attendances.userId))
    .where(eq(attendances.sessionId, session.id))
    .orderBy(asc(students.searchName), asc(students.matricule))
    .all();
  return { ...session, rows };
}
export type SessionBook = NonNullable<ReturnType<typeof sessionBook>>;

/** Tout un cours : une ligne par étudiant, une colonne par séance clôturée. */
export function courseBook(courseId: string) {
  const course = db()
    .select({ id: courses.id, name: courses.name, promotionId: courses.promotionId, promotion: promotions.name, year: promotions.year, prof: users.name })
    .from(courses)
    .innerJoin(promotions, eq(promotions.id, courses.promotionId))
    .leftJoin(users, eq(users.id, courses.profId))
    .where(eq(courses.id, courseId))
    .get();
  if (!course) return null;
  const list = sessionRows(and(closed, eq(sessions.courseId, courseId))).reverse();
  const column = new Map(list.map((s, i) => [s.id, i]));
  const marks = new Map<string, (boolean | null)[]>();
  const all = db()
    .select({ sessionId: attendances.sessionId, studentId: attendances.studentId, present: attendances.present })
    .from(attendances)
    .innerJoin(sessions, eq(sessions.id, attendances.sessionId))
    .where(and(closed, eq(sessions.courseId, courseId)))
    .all();
  for (const m of all) {
    if (!marks.has(m.studentId)) marks.set(m.studentId, list.map(() => null));
    marks.get(m.studentId)![column.get(m.sessionId)!] = m.present;
  }
  // Les étudiants de la promotion, et ceux qui l'ont quittée mais étaient là à une séance.
  const seen = db().selectDistinct({ id: attendances.studentId }).from(attendances).innerJoin(sessions, eq(sessions.id, attendances.sessionId)).where(and(closed, eq(sessions.courseId, courseId)));
  const rows = db()
    .select({ id: students.id, name: students.name, matricule: students.matricule })
    .from(students)
    .where(or(and(eq(students.promotionId, course.promotionId), eq(students.active, true)), inArray(students.id, seen)))
    .orderBy(asc(students.searchName), asc(students.matricule))
    .all()
    .map((s) => {
      const m = marks.get(s.id) ?? list.map(() => null);
      return { ...s, marks: m, present: m.filter((x) => x === true).length, absent: m.filter((x) => x === false).length };
    });
  return { ...course, sessions: list, rows };
}
export type CourseBook = NonNullable<ReturnType<typeof courseBook>>;
