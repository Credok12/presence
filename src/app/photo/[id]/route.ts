import { eq } from "drizzle-orm";
import { db } from "@/db";
import { studentPhotos, students } from "@/db/schema";
import { coursesOf } from "@/lib/attendance/server";
import { requireUser } from "@/lib/session";

/** Visible par l'admin, et par les profs et CP de cette promotion. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const p = db()
    .select({ jpeg: studentPhotos.jpeg, promotionId: students.promotionId })
    .from(studentPhotos)
    .innerJoin(students, eq(students.id, studentPhotos.studentId))
    .where(eq(studentPhotos.studentId, id))
    .get();
  const { role } = user;
  if (!p || (role !== "admin" && !coursesOf({ ...user, role }).some((c) => c.promotionId === p.promotionId))) return new Response("Introuvable", { status: 404 });
  return new Response(new Uint8Array(p.jpeg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" } });
}
