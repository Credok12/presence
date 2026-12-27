import "server-only";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { courses, promotions, students } from "@/db/schema";
import type { SessionUser } from "./session";

/** Le prof voit ses cours ; le CP voit tous les cours de sa promotion. */
export function myCourses(user: SessionUser) {
  if (user.role === "cp" && !user.promotionId) return [];
  const size = db()
    .select({ promotionId: students.promotionId, n: count().as("n") })
    .from(students)
    .where(eq(students.active, true))
    .groupBy(students.promotionId)
    .as("size");
  return db()
    .select({
      id: courses.id,
      name: courses.name,
      promotionId: courses.promotionId,
      promotion: promotions.name,
      students: size.n,
    })
    .from(courses)
    .innerJoin(promotions, eq(promotions.id, courses.promotionId))
    .leftJoin(size, eq(size.promotionId, courses.promotionId))
    .where(user.role === "cp" ? eq(courses.promotionId, user.promotionId!) : eq(courses.profId, user.id))
    .orderBy(asc(promotions.name), asc(courses.name))
    .all();
}

export function myPromotions(user: SessionUser) {
  const ids = user.role === "cp" ? (user.promotionId ? [user.promotionId] : []) : myCourses(user).map((c) => c.promotionId);
  if (!ids.length) return [];
  return db().select().from(promotions).where(inArray(promotions.id, ids)).orderBy(asc(promotions.name)).all();
}

export function activeStudents(promotionId: string) {
  return db()
    .select({ id: students.id, name: students.name, matricule: students.matricule, searchName: students.searchName })
    .from(students)
    .where(and(eq(students.promotionId, promotionId), eq(students.active, true)))
    .orderBy(asc(students.searchName))
    .all();
}
