import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { PrintButton } from "@/components/buttons";
import { Icon } from "@/components/icon";
import { Qr } from "@/components/qr";
import { db } from "@/db";
import { promotions, students } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "QR Codes à imprimer" };
const PER_PAGE = 12;

export default async function SheetPage({ searchParams }: { searchParams: Promise<{ promo?: string; etudiant?: string }> }) {
  await requireAdmin();
  const { promo, etudiant } = await searchParams;
  const list = db()
    .select({ id: students.id, name: students.name, matricule: students.matricule, qrToken: students.qrToken, promotion: promotions.name })
    .from(students)
    .innerJoin(promotions, eq(promotions.id, students.promotionId))
    .where(etudiant ? eq(students.id, etudiant) : and(eq(students.promotionId, promo ?? ""), eq(students.active, true)))
    .orderBy(asc(students.searchName))
    .all();
  if (!list.length) notFound();
  const pages = Array.from({ length: Math.ceil(list.length / PER_PAGE) }, (_, i) => list.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  return (
    <main className="sheets">
      <div className="sheet-bar row wrap between no-print">
        <Link className="btn" href={etudiant ? `/admin/etudiants/${etudiant}` : `/admin/etudiants?promo=${promo}`}><Icon name="left" />Retour</Link>
        <p className="muted">{plural(list.length, "QR Code", "QR Codes")}, {plural(pages.length, "page")} A4</p>
        <PrintButton />
      </div>
      {pages.map((page, i) => (
        <section key={i} className="sheet">
          <header className="row between" style={{ alignItems: "flex-end" }}>
            <div className="tight"><h1>{list[0].promotion}</h1><p>Découpez et donnez à chaque étudiant son QR Code.</p></div>
            <span>Page {i + 1} sur {pages.length}</span>
          </header>
          <div className="sheet-grid">
            {page.map((s) => (
              <div key={s.id} className="qr-card"><Qr token={s.qrToken} label={`QR Code de ${s.name}`} /><div className="tight"><b>{s.name}</b><span>{s.matricule}</span></div></div>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
