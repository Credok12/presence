import type { Metadata } from "next";
import { Profile } from "@/components/profile";
import { Head } from "@/components/ui";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Mon compte" };
export default async function AdminProfilePage() {
  const user = await requireAdmin();
  return (
    <>
      <Head title="Mon compte" sub="Vos informations et votre mot de passe" />
      <Profile user={user} />
    </>
  );
}
