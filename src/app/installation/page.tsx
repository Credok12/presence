import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { install } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { AuthFrame } from "@/components/auth-frame";
import { Field } from "@/components/ui";
import { db } from "@/db";
import { users } from "@/db/schema";

export const metadata: Metadata = { title: "Premier lancement" };

export default async function InstallPage() {
  await connection();
  if (db().select({ id: users.id }).from(users).limit(1).get()) redirect("/connexion");
  return (
    <AuthFrame>
      <div className="tight" style={{ gap: 8 }}>
        <h1>Bienvenue</h1>
        <p className="muted">Créez le compte de l’administrateur. C’est lui qui ajoutera les profs et les CP.</p>
      </div>
      <ActionForm action={install} submit="Créer mon compte" button="btn main big">
        <Field label="Nom complet" name="name" autoComplete="name" required />
        <Field label="Téléphone ou e-mail" name="login" autoComplete="username" autoCapitalize="none" required />
        <Field label="Mot de passe" name="password" type="password" autoComplete="new-password" minLength={8} required hint="Au moins 8 caractères." />
        <Field label="Répétez le mot de passe" name="again" type="password" autoComplete="new-password" required />
      </ActionForm>
    </AuthFrame>
  );
}
