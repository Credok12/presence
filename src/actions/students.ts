"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { promotions, students } from "@/db/schema";
import { audit } from "@/lib/audit";
import { newQrToken } from "@/lib/crypto";
import { isForeignKeyError, isUniqueError, type FormState } from "@/lib/form";
import { checkStudent, ImportError, MAX_ROWS, parseStudents, type ImportRow } from "@/lib/import";
import { requireAdmin } from "@/lib/session";
import { clean, cleanMatricule, plain, plural } from "@/lib/text";

const findPromotion = (id: string) => db().select().from(promotions).where(eq(promotions.id, id)).get();

export async function saveStudent(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const name = clean(fd.get("name"));
  const matricule = cleanMatricule(fd.get("matricule"));
  const promotionId = clean(fd.get("promotionId"));
  const bad = checkStudent(name, matricule);
  if (bad) return { error: `${bad}.` };
  if (!findPromotion(promotionId)) return { error: "Choisissez une promotion." };
  const values = { name, matricule, promotionId, searchName: plain(name) };
  let saved = id;
  try {
    if (id) db().update(students).set(values).where(eq(students.id, id)).run();
    else saved = db().insert(students).values({ ...values, qrToken: newQrToken() }).returning({ id: students.id }).get().id;
  } catch (e) {
    if (isUniqueError(e)) return { error: `Le matricule ${matricule} est déjà utilisé.` };
    throw e;
  }
  audit(me.id, id ? "étudiant modifié" : "étudiant ajouté", `${matricule} ${name}`);
  revalidatePath("/admin", "layout");
  if (id) return { ok: "Modifications enregistrées." };
  redirect(`/admin/etudiants/${saved}`);
}

export async function setStudentActive(id: string, active: boolean): Promise<FormState> {
  const me = await requireAdmin();
  const s = db().update(students).set({ active }).where(eq(students.id, id)).returning().get();
  if (!s) return { error: "Cet étudiant n’existe plus." };
  audit(me.id, active ? "étudiant réactivé" : "étudiant désactivé", `${s.matricule} ${s.name}`);
  revalidatePath("/admin", "layout");
  return { ok: active ? "Étudiant réactivé." : "Étudiant désactivé." };
}

/** Pour un QR Code perdu ou copié : l'ancien ne marche plus. */
export async function renewQr(id: string): Promise<FormState> {
  const me = await requireAdmin();
  const s = db().update(students).set({ qrToken: newQrToken() }).where(eq(students.id, id)).returning().get();
  if (!s) return { error: "Cet étudiant n’existe plus." };
  audit(me.id, "QR Code remplacé", `${s.matricule} ${s.name}`);
  revalidatePath("/admin", "layout");
  return { ok: "Nouveau QR Code créé. L’ancien ne marche plus." };
}

export async function deleteStudent(id: string): Promise<FormState> {
  const me = await requireAdmin();
  let promotionId = "";
  try {
    const s = db().delete(students).where(eq(students.id, id)).returning().get();
    if (s) {
      promotionId = s.promotionId;
      audit(me.id, "étudiant supprimé", `${s.matricule} ${s.name}`);
    }
  } catch (e) {
    if (isForeignKeyError(e)) return { error: "Cet étudiant a déjà des présences. Désactivez-le plutôt." };
    throw e;
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/etudiants?promo=${promotionId}`);
}

export type ImportPreview = { error: string } | { file: string; rows: ImportRow[]; ready: number };

/** Lit le fichier et signale les problèmes, sans rien enregistrer. */
export async function previewImport(fd: FormData): Promise<ImportPreview> {
  await requireAdmin();
  const file = fd.get("file");
  const promo = findPromotion(clean(fd.get("promotionId")));
  if (!promo) return { error: "Choisissez une promotion." };
  if (!(file instanceof File) || !file.size) return { error: "Choisissez un fichier Excel ou CSV." };
  let rows: ImportRow[];
  try {
    rows = await parseStudents(file.name, await file.arrayBuffer(), promo.name);
  } catch (e) {
    if (e instanceof ImportError) return { error: e.message };
    throw e;
  }
  const known = existing(rows.map((r) => r.matricule));
  for (const r of rows) {
    const s = known.get(r.matricule);
    if (!r.problem && s) r.problem = `Déjà enregistré : ${s}`;
  }
  rows.sort((a, b) => Number(!a.problem) - Number(!b.problem) || a.line - b.line);
  return { file: file.name, rows, ready: rows.filter((r) => !r.problem).length };
}

function existing(matricules: string[]) {
  const found = new Map<string, string>();
  for (let i = 0; i < matricules.length; i += 500)
    for (const s of db()
      .select({ m: students.matricule, n: students.name })
      .from(students)
      .where(inArray(students.matricule, matricules.slice(i, i + 500)))
      .all())
      found.set(s.m, s.n);
  return found;
}

const rowsSchema = z.array(z.object({ name: z.string().max(200), matricule: z.string().max(60) })).min(1).max(MAX_ROWS);

export async function saveImport(promotionId: string, input: unknown): Promise<FormState> {
  const me = await requireAdmin();
  const promo = findPromotion(clean(promotionId));
  const parsed = rowsSchema.safeParse(input);
  if (!promo || !parsed.success) return { error: "L’import n’est plus valable. Choisissez le fichier à nouveau." };
  const added = db().transaction((tx) => {
    let n = 0;
    for (const r of parsed.data) {
      const name = clean(r.name);
      const matricule = cleanMatricule(r.matricule);
      if (checkStudent(name, matricule)) continue;
      n += tx
        .insert(students)
        .values({ name, matricule, searchName: plain(name), promotionId: promo.id, qrToken: newQrToken() })
        .onConflictDoNothing({ target: students.matricule })
        .run().changes;
    }
    audit(me.id, "import", `${plural(n, "étudiant")} dans ${promo.name}`, tx);
    return n;
  });
  revalidatePath("/admin", "layout");
  redirect(`/admin/etudiants?promo=${promo.id}&ajout=${added}`);
}
