import "server-only";
import { and, asc, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { courses, promotions, students, users } from "@/db/schema";

/** Promotions avec leur effectif et leur CP. */
export function promotionList() {
  const sizes = new Map(
    db().select({ id: students.promotionId, n: count() }).from(students).where(eq(students.active, true)).groupBy(students.promotionId).all().map((r) => [r.id, r.n]),
  );
  const cps = new Map(
    db().select({ id: users.id, name: users.name, promotionId: users.promotionId }).from(users).where(and(eq(users.role, "cp"), eq(users.active, true))).all().map((u) => [u.promotionId, u]),
  );
  return db().select().from(promotions).orderBy(asc(promotions.name)).all()
    .map((p) => ({ ...p, students: sizes.get(p.id) ?? 0, cp: cps.get(p.id) ?? null }));
}

export function courseList() {
  return db()
    .select({ id: courses.id, name: courses.name, promotionId: courses.promotionId, promotion: promotions.name, profId: courses.profId, prof: users.name })
    .from(courses)
    .innerJoin(promotions, eq(promotions.id, courses.promotionId))
    .leftJoin(users, eq(users.id, courses.profId))
    .orderBy(asc(promotions.name), asc(courses.name))
    .all();
}

export function accountList(role: "prof" | "cp") {
  return db().select({ id: users.id, name: users.name }).from(users).where(and(eq(users.role, role), eq(users.active, true))).orderBy(asc(users.name)).all();
}
