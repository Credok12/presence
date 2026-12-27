"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { courses, promotions, users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { isForeignKeyError, isUniqueError, type FormState } from "@/lib/form";
import { requireAdmin } from "@/lib/session";
import { academicYear, clean } from "@/lib/text";

export async function savePromotion(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const name = clean(fd.get("name"));
  const faculty = clean(fd.get("faculty"));
  if (!name || name.length > 80 || faculty.length > 120) return { error: "Écrivez le nom de la promotion." };
  let saved: string | undefined;
  try {
    saved = id
      ? db().update(promotions).set({ name, faculty }).where(eq(promotions.id, id)).returning({ id: promotions.id }).get()?.id
      : db().insert(promotions).values({ name, faculty, year: academicYear() }).returning({ id: promotions.id }).get().id;
  } catch (e) {
    if (isUniqueError(e)) return { error: `La promotion « ${name} » existe déjà.` };
    throw e;
  }
  if (!saved) return { error: "Cette promotion n’existe plus." };
  audit(me.id, id ? "promotion modifiée" : "promotion créée", name);
  revalidatePath("/admin", "layout");
  redirect(`/admin/promotions?p=${saved}`);
}

export async function deletePromotion(id: string): Promise<FormState> {
  const me = await requireAdmin();
  try {
    const p = db().delete(promotions).where(eq(promotions.id, id)).returning({ name: promotions.name }).get();
    if (p) audit(me.id, "promotion supprimée", p.name);
  } catch (e) {
    if (isForeignKeyError(e)) return { error: "Cette promotion contient encore des étudiants ou des cours." };
    throw e;
  }
  revalidatePath("/admin", "layout");
  redirect("/admin/promotions");
}

export async function saveCourse(promotionId: string, id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const name = clean(fd.get("name"));
  const profId = clean(fd.get("profId")) || null;
  if (!name || name.length > 120) return { error: "Écrivez le nom du cours." };
  if (profId && !db().select().from(users).where(and(eq(users.id, profId), eq(users.role, "prof"))).get())
    return { error: "Ce prof n’existe plus." };
  try {
    if (id) db().update(courses).set({ name, profId }).where(and(eq(courses.id, id), eq(courses.promotionId, promotionId))).run();
    else db().insert(courses).values({ name, profId, promotionId }).run();
  } catch (e) {
    if (isUniqueError(e)) return { error: `Cette promotion a déjà un cours « ${name} ».` };
    if (isForeignKeyError(e)) return { error: "Cette promotion n’existe plus." };
    throw e;
  }
  audit(me.id, id ? "cours modifié" : "cours créé", name);
  revalidatePath("/admin", "layout");
  redirect(`/admin/promotions?p=${promotionId}`);
}

export async function deleteCourse(promotionId: string, id: string): Promise<FormState> {
  const me = await requireAdmin();
  try {
    const c = db().delete(courses).where(and(eq(courses.id, id), eq(courses.promotionId, promotionId))).returning({ name: courses.name }).get();
    if (c) audit(me.id, "cours supprimé", c.name);
  } catch (e) {
    if (isForeignKeyError(e)) return { error: "Ce cours a déjà des présences : il ne peut pas être supprimé." };
    throw e;
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/promotions?p=${promotionId}`);
}
