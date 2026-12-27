import { eq } from "drizzle-orm";
import { db } from "@/db";
import { students } from "@/db/schema";
import { qrPng } from "@/lib/qr";
import { requireAdmin } from "@/lib/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const s = db().select().from(students).where(eq(students.id, id)).get();
  if (!s) return new Response("Introuvable", { status: 404 });
  const name = `QR ${s.matricule} ${s.name}.png`;
  return new Response(new Uint8Array(await qrPng(s.qrToken)), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="qr.png"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
