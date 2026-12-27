"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { studentPhotos, students } from "@/db/schema";
import { audit } from "@/lib/audit";
import type { FormState } from "@/lib/form";
import { PHOTO_MAX_BYTES } from "@/lib/photo";
import { requireAdmin } from "@/lib/session";
import { cleanMatricule } from "@/lib/text";

async function store(me: string, where: ReturnType<typeof eq>, file: unknown): Promise<FormState> {
  if (!(file instanceof Blob) || !file.size || file.size > PHOTO_MAX_BYTES) return { error: "Cette photo ne peut pas être lue." };
  const jpeg = Buffer.from(await file.arrayBuffer());
  if (jpeg.readUIntBE(0, 3) !== 0xffd8ff) return { error: "Cette photo ne peut pas être lue." };
  const s = db().select({ id: students.id, name: students.name, matricule: students.matricule }).from(students).where(where).get();
  if (!s) return { error: "Aucun étudiant avec ce matricule." };
  const values = { jpeg, version: Date.now() };
  db().insert(studentPhotos).values({ studentId: s.id, ...values }).onConflictDoUpdate({ target: studentPhotos.studentId, set: values }).run();
  audit(me, "photo enregistrée", `${s.matricule} ${s.name}`);
  return { ok: s.name };
}

export async function savePhoto(studentId: string, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const r = await store(me.id, eq(students.id, studentId), fd.get("photo"));
  revalidatePath("/admin", "layout");
  return r;
}

/** Envoi de plusieurs photos : le nom du fichier est le matricule. */
export async function savePhotoByMatricule(matricule: string, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  return store(me.id, eq(students.matricule, cleanMatricule(matricule)), fd.get("photo"));
}

export async function removePhoto(studentId: string): Promise<FormState> {
  const me = await requireAdmin();
  if (db().delete(studentPhotos).where(eq(studentPhotos.studentId, studentId)).run().changes) audit(me.id, "photo retirée", studentId);
  revalidatePath("/admin", "layout");
  return { ok: "Photo retirée." };
}
