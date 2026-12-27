"use server";

import { redirect } from "next/navigation";
import { and, count, eq, gt, lt } from "drizzle-orm";
import { db } from "@/db";
import { loginFailures, users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import type { FormState } from "@/lib/form";
import { closeOtherSessions, closeSession, getUser, openSession } from "@/lib/session";
import { clean, normalizeLogin } from "@/lib/text";

const MAX_FAILURES = 5;
const WINDOW = 15 * 60_000;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

function checkNewPassword(password: string, again: string) {
  if (password.length < 8) return "Choisissez un mot de passe d’au moins 8 caractères.";
  if (password.length > 200) return "Ce mot de passe est trop long.";
  if (password !== again) return "Les deux mots de passe sont différents.";
  return "";
}

/** Premier lancement : crée le compte admin. Impossible dès qu'un compte existe. */
export async function install(_: FormState, fd: FormData): Promise<FormState> {
  const name = clean(fd.get("name"));
  const login = normalizeLogin(fd.get("login"));
  const password = str(fd, "password");
  if (!name || name.length > 120) return { error: "Écrivez votre nom complet." };
  if (!login) return { error: "Écrivez un numéro de téléphone ou un e-mail correct." };
  const bad = checkNewPassword(password, str(fd, "again"));
  if (bad) return { error: bad };
  const passwordHash = await hashPassword(password);
  const id = db().transaction((tx) => {
    if (tx.select({ n: count() }).from(users).get()!.n > 0) return null;
    const u = tx
      .insert(users)
      .values({ name, login, role: "admin", passwordHash, mustChangePassword: false })
      .returning({ id: users.id })
      .get();
    audit(u.id, "installation", name, tx);
    return u.id;
  });
  if (!id) redirect("/connexion");
  await openSession(id);
  redirect("/admin");
}

// Comparé quand le compte n'existe pas, pour répondre dans le même temps.
let dummy: Promise<string> | undefined;

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const wrong = { error: "Identifiant ou mot de passe incorrect." };
  const id = normalizeLogin(fd.get("login"));
  const password = str(fd, "password");
  if (!id || !password || password.length > 200) return wrong;

  const since = new Date(Date.now() - WINDOW);
  const failures = db()
    .select({ n: count() })
    .from(loginFailures)
    .where(and(eq(loginFailures.login, id), gt(loginFailures.at, since)))
    .get()!.n;
  if (failures >= MAX_FAILURES) return { error: "Trop d’essais. Réessayez dans 15 minutes." };
  // Compté avant la vérification : des essais simultanés ne passent pas la limite.
  const attempt = db().insert(loginFailures).values({ login: id, at: new Date() }).returning().get();

  const user = db().select().from(users).where(eq(users.login, id)).get();
  const ok = await verifyPassword(
    password,
    user?.passwordHash ?? (await (dummy ??= hashPassword("compte inexistant"))),
  );
  if (!user || !ok) return wrong;
  if (!user.active) {
    db().delete(loginFailures).where(eq(loginFailures.id, attempt.id)).run();
    return { error: "Ce compte est désactivé. Adressez-vous à l’administration." };
  }
  db().delete(loginFailures).where(eq(loginFailures.login, id)).run();
  db().delete(loginFailures).where(lt(loginFailures.at, since)).run();
  await openSession(user.id);
  redirect(user.mustChangePassword ? "/mot-de-passe" : user.role === "admin" ? "/admin" : "/");
}

export async function logout() {
  await closeSession();
  redirect("/connexion");
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const me = await getUser();
  if (!me) redirect("/connexion");
  const row = db().select().from(users).where(eq(users.id, me.id)).get()!;
  // À la première connexion, la personne vient de saisir le mot de passe provisoire.
  if (!me.mustChangePassword && !(await verifyPassword(str(fd, "current").slice(0, 200), row.passwordHash)))
    return { error: "Le mot de passe actuel est incorrect." };
  const password = str(fd, "password");
  const bad = checkNewPassword(password, str(fd, "again"));
  if (bad) return { error: bad };
  if (await verifyPassword(password, row.passwordHash))
    return { error: "Choisissez un mot de passe différent de l’ancien." };
  db()
    .update(users)
    .set({ passwordHash: await hashPassword(password), mustChangePassword: false })
    .where(eq(users.id, me.id))
    .run();
  await closeOtherSessions(me.id);
  audit(me.id, "mot de passe changé");
  redirect(me.role === "admin" ? "/admin" : "/");
}
