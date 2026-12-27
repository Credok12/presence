import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { ImportForm } from "@/components/import-form";
import { Head } from "@/components/ui";
import { promotionList } from "@/lib/admin";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Importer des étudiants" };
export default async function ImportPage({ searchParams }: { searchParams: Promise<{ promo?: string }> }) {
  await requireAdmin();
  const { promo } = await searchParams;
  const promotions = promotionList().map(({ id, name }) => ({ id, name }));
  return (
    <>
      <Head title="Importer des étudiants" sub="Vous vérifiez la liste avant de l’enregistrer">
        <a className="btn" href="/admin/modele-etudiants" download><Icon name="down" />Modèle Excel à remplir</a>
      </Head>
      {promotions.length ? (
        <ImportForm promotions={promotions} promotionId={promotions.some((p) => p.id === promo) ? promo! : promotions.length === 1 ? promotions[0].id : ""} />
      ) : (
        <div className="card empty"><p>Créez d’abord la promotion de ces étudiants.</p><Link className="btn main" href="/admin/promotions?ajout=promotion">Créer une promotion</Link></div>
      )}
    </>
  );
}
