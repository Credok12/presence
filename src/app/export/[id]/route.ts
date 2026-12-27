import { and, eq } from "drizzle-orm";
import { attendanceSessions } from "@/db/schema";
import { closeForgotten, coursesOf } from "@/lib/attendance/server";
import { courseXlsx, fileName, sessionXlsx } from "@/lib/excel";
import { courseBook, sessionBook } from "@/lib/history";
import { requireUser } from "@/lib/session";
import { isDay } from "@/lib/time";

const missing = () => new Response("Introuvable", { status: 404 });

function xlsx(data: ArrayBuffer, name: string) {
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="presences.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}

/** Fichier Excel d'un cours, ou d'une seule séance avec ?d=AAAA-MM-JJ. L'admin a tous les cours, le prof et le CP les leurs. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { role } = user;
  if (role !== "admin" && !coursesOf({ ...user, role }).some((c) => c.id === id)) return missing();
  closeForgotten();
  const query = new URL(request.url).searchParams;
  const day = query.get("d");
  if (day) {
    const s = isDay(day) ? sessionBook(and(eq(attendanceSessions.courseId, id), eq(attendanceSessions.day, day))!) : null;
    return s?.closedAt ? xlsx(await sessionXlsx(s), fileName(s)) : missing();
  }
  const book = courseBook(id);
  if (!book) return missing();
  const name = fileName({ course: book.name, promotion: book.promotion });
  if (!query.has("apercu")) return xlsx(await courseXlsx(book), name);
  // Aperçu pour le téléphone : les trois dernières séances de quelques étudiants.
  return Response.json(
    { name, days: book.sessions.slice(-3).map((s) => s.day), rows: book.rows.slice(0, 7).map((s) => ({ id: s.id, name: s.name, marks: s.marks.slice(-3), absent: s.absent })), more: Math.max(0, book.rows.length - 7) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
