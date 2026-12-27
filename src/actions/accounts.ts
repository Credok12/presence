"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, ne, notInArray, or } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { courses, promotions, sessions, users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { hashPassword, newTempPassword } from "@/lib/crypto";
import { isUniqueError, type FormState } from "@/lib/form";
import { requireAdmin } from "@/lib/session";
import { clean, normalizeLogin } from "@/lib/text";

const ids = (fd: FormData, k: string) => fd.getAll(k).filter((v): v is string => typeof v === "string");

function readIdentity(fd: FormData) {
  const name = clean(fd.get("name"));
  const login = normalizeLogin(fd.get("login"));
  if (!name || name.length > 120) return { error: "Écrivez le nom complet." } as const;
  if (!login) return { error: "Écrivez un numéro de téléphone ou un e-mail correct." } as const;
  return { name, login } as const;
}

/** Une promotion a un seul CP : le nouveau remplace l'ancien. */
function setCp(tx: Tx, promotionId: string, userId: string | null) {
  tx.update(users)
    .set({ promotionId: null })
    .where(and(eq(users.promotionId, promotionId), userId ? ne(users.id, userId) : undefined))
    .run();
  if (userId) tx.update(users).set({ promotionId }).where(and(eq(users.id, userId), eq(users.role, "cp"))).run();
}

/** Donne au prof les cours choisis, sans jamais prendre ceux d'un autre prof. */
function setCourses(tx: Tx, userId: string, chosen: string[]) {
  tx.update(courses)
    .set({ profId: null })
    .where(and(eq(courses.profId, userId), chosen.length ? notInArray(courses.id, chosen) : undefined))
    .run();
  if (chosen.length)
    tx.update(courses)
      .set({ profId: userId })
      .where(and(inArray(courses.id, chosen), or(isNull(courses.profId), eq(courses.profId, userId))))
      .run();
}

export async function createAccount(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const who = readIdentity(fd);
  if ("error" in who) return { error: who.error };
  const role = fd.get("role") === "cp" ? "cp" : "prof";
  const promotionId = clean(fd.get("promotionId"));
  if (role === "cp" && !db().select().from(promotions).where(eq(promotions.id, promotionId)).get())
    return { error: "Choisissez la promotion de ce CP." };
  const password = newTempPassword();
  const passwordHash = await hashPassword(password);
  try {
    db().transaction((tx) => {
      const u = tx.insert(users).values({ ...who, role, passwordHash }).returning({ id: users.id }).get();
      if (role === "cp") setCp(tx, promotionId, u.id);
      else setCourses(tx, u.id, ids(fd, "courseId"));
      audit(me.id, "compte créé", `${who.name} (${role})`, tx);
    });
  } catch (e) {
    if (isUniqueError(e)) return { error: "Ce téléphone ou cet e-mail a déjà un compte." };
    throw e;
  }
  revalidatePath("/admin", "layout");
  return { ok: "Compte créé.", secret: { name: who.name, login: who.login, password } };
}

export async function updateAccount(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const who = readIdentity(fd);
  if ("error" in who) return { error: who.error };
  const target = db().select().from(users).where(eq(users.id, id)).get();
  if (!target) return { error: "Ce compte n’existe plus." };
  try {
    db().transaction((tx) => {
      tx.update(users).set(who).where(eq(users.id, id)).run();
      if (target.role === "prof") setCourses(tx, id, ids(fd, "courseId"));
      if (target.role === "cp") {
        const promotionId = clean(fd.get("promotionId"));
        if (promotionId) setCp(tx, promotionId, id);
        else tx.update(users).set({ promotionId: null }).where(eq(users.id, id)).run();
      }
      audit(me.id, "compte modifié", who.name, tx);
    });
  } catch (e) {
    if (isUniqueError(e)) return { error: "Ce téléphone ou cet e-mail a déjà un compte." };
    throw e;
  }
  revalidatePath("/admin", "layout");
  return { ok: "Modifications enregistrées." };
}

export async function resetPassword(id: string): Promise<FormState> {
  const me = await requireAdmin();
  const target = db().select().from(users).where(eq(users.id, id)).get();
  if (!target) return { error: "Ce compte n’existe plus." };
  if (target.id === me.id) return { error: "Changez votre mot de passe depuis « Mon compte »." };
  const password = newTempPassword();
  const passwordHash = await hashPassword(password);
  db().transaction((tx) => {
    tx.update(users).set({ passwordHash, mustChangePassword: true }).where(eq(users.id, id)).run();
    tx.delete(sessions).where(eq(sessions.userId, id)).run();
    audit(me.id, "mot de passe réinitialisé", target.name, tx);
  });
  return { ok: "Nouveau mot de passe provisoire créé.", secret: { name: target.name, login: target.login, password } };
}

export async function setAccountActive(id: string, active: boolean): Promise<FormState> {
  const me = await requireAdmin();
  if (id === me.id) return { error: "Vous ne pouvez pas désactiver votre propre compte." };
  db().transaction((tx) => {
    const u = tx.update(users).set({ active }).where(eq(users.id, id)).returning({ name: users.name }).get();
    if (!active) tx.delete(sessions).where(eq(sessions.userId, id)).run();
    audit(me.id, active ? "compte réactivé" : "compte désactivé", u?.name, tx);
  });
  revalidatePath("/admin", "layout");
  return { ok: active ? "Compte réactivé." : "Compte désactivé." };
}

export async function chooseCp(promotionId: string, _: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const userId = clean(fd.get("userId")) || null;
  const cp = userId
    ? db().select().from(users).where(and(eq(users.id, userId), eq(users.role, "cp"), eq(users.active, true))).get()
    : null;
  if (userId && !cp) return { error: "Ce CP n’existe plus." };
  const promo = db().select().from(promotions).where(eq(promotions.id, promotionId)).get();
  if (!promo) return { error: "Cette promotion n’existe plus." };
  db().transaction((tx) => {
    setCp(tx, promotionId, userId);
    audit(me.id, "CP choisi", `${promo.name} : ${cp?.name ?? "aucun"}`, tx);
  });
  revalidatePath("/admin", "layout");
  return { ok: "CP enregistré." };
}
