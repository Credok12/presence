import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { login } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { AuthFrame } from "@/components/auth-frame";
import { Gauge } from "@/components/gauge";
import { Field } from "@/components/ui";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getUser } from "@/lib/session";

export const metadata: Metadata = { title: "Connexion" };

export default async function LoginPage() {
  const user = await getUser();
  if (user) redirect(user.role === "admin" ? "/admin" : "/");
  if (!db().select({ id: users.id }).from(users).limit(1).get()) redirect("/installation");
  return (
    <AuthFrame>
      <div className="stack phone-only">
        <Gauge total={48} on={48} label="" width={220} />
        <h1>Présence</h1>
      </div>
      <div className="tight pc-only" style={{ gap: 8 }}>
        <h1>Bienvenue !</h1>
        <p className="muted">Vos cours, vos étudiants, vos présences.</p>
      </div>
      <ActionForm action={login} submit="Se connecter" button="btn main big">
        <Field label="Téléphone ou e-mail" name="login" autoComplete="username" autoCapitalize="none" required />
        <Field label="Mot de passe" name="password" type="password" autoComplete="current-password" required />
      </ActionForm>
      <p className="foot">Pas de compte ou mot de passe oublié ?<br />Adressez-vous à l’administration.</p>
    </AuthFrame>
  );
}
