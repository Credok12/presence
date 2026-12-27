import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { newSessionToken, sha256 } from "./crypto";

const COOKIE = "presence_session";
const DAYS = 30;

export type SessionUser = {
  id: string;
  name: string;
  login: string;
  role: "admin" | "prof" | "cp";
  promotionId: string | null;
  mustChangePassword: boolean;
};

export async function openSession(userId: string) {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + DAYS * 86_400_000);
  db().delete(sessions).where(lt(sessions.expiresAt, new Date())).run();
  db().insert(sessions).values({ tokenHash: sha256(token), userId, expiresAt }).run();
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function closeSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) db().delete(sessions).where(eq(sessions.tokenHash, sha256(token))).run();
  jar.delete(COOKIE);
}

/** Déconnecte les autres appareils après un changement de mot de passe. */
export async function closeOtherSessions(userId: string) {
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  db()
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, sha256(token))))
    .run();
}

export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = db()
    .select({
      id: users.id,
      name: users.name,
      login: users.login,
      role: users.role,
      promotionId: users.promotionId,
      mustChangePassword: users.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, sha256(token)),
        gt(sessions.expiresAt, new Date()),
        eq(users.active, true),
      ),
    )
    .get();
  return row ?? null;
});

/** À appeler dans chaque page, action et route : c'est la seule barrière. */
export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/connexion");
  if (user.mustChangePassword) redirect("/mot-de-passe");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");
  return user;
}

/** Prof ou CP. L'admin a son propre espace. */
export async function requireStaff() {
  const user = await requireUser();
  if (user.role === "admin") redirect("/admin");
  return user as SessionUser & { role: "prof" | "cp" };
}
