import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { logout } from "@/actions/auth";
import { AuthFrame } from "@/components/auth-frame";
import { PasswordForm } from "@/components/password-form";
import { getUser } from "@/lib/session";

export const metadata: Metadata = { title: "Votre mot de passe" };

export default async function FirstPasswordPage() {
  const user = await getUser();
  if (!user) redirect("/connexion");
  if (!user.mustChangePassword) redirect("/");
  return (
    <AuthFrame>
      <div className="tight" style={{ gap: 8 }}>
        <h1>Bonjour, {user.name}</h1>
        <p className="muted">Choisissez votre propre mot de passe. Il remplace le mot de passe provisoire.</p>
      </div>
      <PasswordForm first />
      <form action={logout} className="foot"><button className="btn soft">Se déconnecter</button></form>
    </AuthFrame>
  );
}
