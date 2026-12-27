import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, count, eq, like, or } from "drizzle-orm";
import { Icon } from "@/components/icon";
import { Face, Head, Pager, pageOf, Search } from "@/components/ui";
import { db } from "@/db";
import { promotions, students } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import { plain, plural } from "@/lib/text";

export const metadata: Metadata = { title: "Étudiants" };
const PAGE = 50;

type Query = { promo?: string; q?: string; page?: string; ajout?: string };

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const { promo, q, page, ajout } = await searchParams;
  const list = db().select().from(promotions).orderBy(asc(promotions.name)).all();
  const current = list.find((p) => p.id === promo);
  const needle = plain(String(q ?? "")).replace(/[%_]/g, "");
  const where = and(
    current && eq(students.promotionId, current.id),
    needle ? or(like(students.searchName, `%${needle}%`), like(students.matricule, `%${needle}%`)) : undefined,
  );
  const total = db().select({ n: count() }).from(students).where(where).get()!.n;
  const at = pageOf(page, total, PAGE);
  const rows = db()
    .select({ id: students.id, name: students.name, matricule: students.matricule, active: students.active, promotion: promotions.name })
    .from(students)
    .innerJoin(promotions, eq(promotions.id, students.promotionId))
    .where(where)
    .orderBy(asc(students.searchName), asc(students.matricule))
    .limit(PAGE)
    .offset((at - 1) * PAGE)
    .all();
  const href = (o: Query) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ promo: current?.id, q, ...o })) if (v) p.set(k, v);
    return `/admin/etudiants?${p}`;
  };
  const added = Number(ajout);
  return (
    <>
      <Head title="Étudiants" sub={`${plural(total, "étudiant")}${current ? ` en ${current.name}` : ""}`}>
        {current && total > 0 && <Link className="btn" href={`/admin/planche?promo=${current.id}`}><Icon name="print" />Imprimer les QR Codes</Link>}
        {total > 0 && <Link className="btn" href="/admin/etudiants/photos"><Icon name="camera" />Photos</Link>}
        <Link className="btn" href={`/admin/etudiants/nouveau${current ? `?promo=${current.id}` : ""}`}><Icon name="plus" />Ajouter</Link>
        <Link className="btn main" href={`/admin/etudiants/import${current ? `?promo=${current.id}` : ""}`}><Icon name="up" />Importer</Link>
      </Head>
      {Number.isInteger(added) && ajout && <p role="status" className="alert ok">{plural(added, "étudiant ajouté", "étudiants ajoutés")}, avec leur QR Code.</p>}
      <div className="row wrap between">
        <nav className="chips" aria-label="Promotion">
          <Link className="chip" href={href({ promo: undefined })} aria-current={current ? undefined : "true"}>Toutes</Link>
          {list.map((p) => <Link key={p.id} className="chip" href={href({ promo: p.id })} aria-current={p.id === current?.id ? "true" : undefined}>{p.name}</Link>)}
        </nav>
        <Search action="/admin/etudiants" q={q} label="Nom ou matricule" keep={{ promo: current?.id }} />
      </div>
      <section className="card flush">
        {rows.length ? (
          <div className="scroll">
            <table className="table" style={{ minWidth: 680 }}>
              <thead><tr><th scope="col">Étudiant</th><th scope="col">Matricule</th><th scope="col">Promotion</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <th scope="row"><span className="row"><Face name={s.name} />{s.name}{!s.active && <span className="pill">Désactivé</span>}</span></th>
                    <td className="num">{s.matricule}</td>
                    <td className="muted">{s.promotion}</td>
                    <td className="end"><Link className="btn soft" href={`/admin/etudiants/${s.id}`} aria-label={`Ouvrir ${s.name}`}><Icon name="scan" size={18} />QR Code et infos</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <p>{needle ? `Personne ne correspond à « ${q} ».` : list.length ? "Aucun étudiant pour le moment." : "Créez d’abord une promotion, puis ajoutez ses étudiants."}</p>
            {!needle && !list.length && <Link className="btn main" href="/admin/promotions?ajout=promotion">Créer une promotion</Link>}
          </div>
        )}
      </section>
      <Pager page={at} size={PAGE} total={total} href={(page) => href({ page })} />
    </>
  );
}
