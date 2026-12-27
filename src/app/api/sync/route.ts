import { z } from "zod";
import { sync } from "@/lib/attendance/server";
import type { Event } from "@/lib/attendance/types";
import { getUser } from "@/lib/session";

const MAX_BYTES = 1_000_000;
const key = z.string().min(1).max(80);
const event = z
  .object({
    id: key,
    type: z.enum(["open", "mark", "close", "cancel"]),
    courseId: key,
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    at: z.number().int().positive(),
    studentId: key.optional(),
    present: z.boolean().optional(),
    method: z.enum(["qr", "manuel", "correction"]).optional(),
  })
  .refine((e) => e.type !== "mark" || (e.studentId && e.present !== undefined && e.method));
const versions = z.record(z.string().max(200), z.string().max(40));
const body = z.object({
  user: key,
  now: z.number().int().positive(),
  events: z.array(z.unknown()).max(500),
  have: z.object({ students: versions, sessions: versions, history: z.string().max(40).optional(), rates: z.string().max(40).optional() }),
  want: z.array(z.string().max(200)).max(10).optional(),
});

const fail = (status: number) => Response.json({ error: status }, { status });

export async function POST(request: Request) {
  // Ce type de contenu ne peut pas être envoyé par un autre site sans notre accord.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail(415);
  const user = await getUser();
  if (!user || user.mustChangePassword || user.role === "admin") return fail(401);
  const text = await request.text();
  if (text.length > MAX_BYTES) return fail(413);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail(400);
  }
  const parsed = body.safeParse(json);
  if (!parsed.success) return fail(400);
  if (parsed.data.user !== user.id) return fail(409);

  // Un événement illisible est signalé, il ne bloque pas les autres.
  const events: Event[] = [];
  const unreadable: { id: string; reason: string }[] = [];
  for (const raw of parsed.data.events) {
    const e = event.safeParse(raw);
    if (e.success) events.push(e.data);
    else unreadable.push({ id: String((raw as { id?: unknown } | null)?.id ?? ""), reason: "Un enregistrement illisible a été ignoré." });
  }
  const { id, name, promotionId } = user;
  const res = sync({ id, name, promotionId, role: user.role }, { ...parsed.data, events });
  return Response.json({ ...res, refused: [...unreadable, ...res.refused] }, { headers: { "Cache-Control": "no-store" } });
}
