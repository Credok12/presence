import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { resetPassword, setAccountActive } from "@/actions/accounts";
import { AccountForm } from "@/components/account-form";
import { ActionButton } from "@/components/action-form";
import { Icon } from "@/components/icon";
import { Head } from "@/components/ui";
import { db } from "@/db";
import { users } from "@/db/schema";
import { courseList, promotionList } from "@/lib/admin";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Compte" };
export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const u = db().select({ id: users.id, name: users.name, login: users.login, role: users.role, active: users.active, promotionId: users.promotionId })
    .from(users).where(and(eq(users.id, id), ne(users.role, "admin"))).get();
  if (!u) notFound();
  return (
    <>
      <Head title={u.name} sub={`${u.role === "cp" ? "Chef de promotion" : "Prof"}${u.active ? "" : ", compte désactivé"}`}>
        <Link className="btn" href="/admin/comptes"><Icon name="left" />Retour à la liste</Link>
      </Head>
      <div className="split">
        <section className="card stack"><h2>Informations</h2><AccountForm courses={courseList()} promotions={promotionList()} account={{ ...u, role: u.role as "prof" | "cp" }} /></section>
        <section className="card stack">
          <h2>Accès</h2>
          <ActionButton action={resetPassword.bind(null, u.id)} submit="Nouveau mot de passe" confirm={`${u.name} sera déconnecté et devra utiliser un nouveau mot de passe provisoire. Continuer ?`} />
          <ActionButton key={String(u.active)} action={setAccountActive.bind(null, u.id, !u.active)} submit={u.active ? "Désactiver le compte" : "Réactiver le compte"} button={u.active ? "btn soft danger" : "btn soft"} />
          <p className="note">Un compte désactivé ne peut plus se connecter. Ses données restent.</p>
        </section>
      </div>
    </>
  );
}
