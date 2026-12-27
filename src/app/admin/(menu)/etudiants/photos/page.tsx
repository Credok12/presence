import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { PhotoImport } from "@/components/photo-forms";
import { Head } from "@/components/ui";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Photos des étudiants" };
export default async function PhotosPage() {
  await requireAdmin();
  return (
    <>
      <Head title="Photos des étudiants" sub="Elles aident le prof à vérifier la personne au moment du scan">
        <Link className="btn" href="/admin/etudiants"><Icon name="left" />Retour à la liste</Link>
      </Head>
      <PhotoImport />
    </>
  );
}
