import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { Head, Mark, Meter, Search } from "@/components/ui";
import { courseList, promotionList } from "@/lib/admin";
import { closeForgotten } from "@/lib/attendance/server";
import { fileName } from "@/lib/excel";
import { courseBook, courseRates } from "@/lib/history";
import { requireAdmin } from "@/lib/session";
import { percent, plain, plural } from "@/lib/text";
import { shortDay } from "@/lib/time";

export const metadata: Metadata = { title: "Rapports" };
type Query = { promo?: string; q?: string; cours?: string };
const ROWS = 8;
const DAYS = 6;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  closeForgotten();
  const { promo, q, cours } = await searchParams;
  const promotions = promotionList();
  const current = promotions.find((p) => p.id === promo);
  const needle = plain(String(q ?? ""));
  const rates = courseRates();
  const list = courseList()
    .filter((c) => (!current || c.promotionId === current.id) && plain(c.name).includes(needle))
    .map((c) => ({ ...c, ...(rates.get(c.id) ?? { sessions: 0, present: 0, total: 0 }) }));
  const shown = list.find((c) => c.id === cours && c.sessions) ?? list.find((c) => c.sessions);
  const book = shown && courseBook(shown.id);
  const href = (o: Query) => `/admin/rapports?${new URLSearchParams(Object.entries({ promo: current?.id, q, ...o }).filter((e): e is [string, string] => !!e[1]))}`;
  const days = book?.sessions.slice(-DAYS) ?? [];
  return (
    <>
      <Head title="Rapports" sub="Un fichier Excel séparé pour chaque cours" />
      <div className="row wrap between">
        <nav className="chips" aria-label="Promotion">
          <Link className="chip" href={href({ promo: undefined })} aria-current={current ? undefined : "true"}>Toutes</Link>
          {promotions.map((p) => <Link key={p.id} className="chip" href={href({ promo: p.id })} aria-current={p.id === current?.id ? "true" : undefined}>{p.name}</Link>)}
        </nav>
        <Search action="/admin/rapports" q={q} label="Cours" keep={{ promo: current?.id }} />
      </div>
      <section className="card flush">
        {list.length ? (
          <div className="scroll">
            <table className="table" style={{ minWidth: 760 }}>
              <thead><tr><th scope="col">Cours</th><th scope="col">Prof</th><th scope="col">Séances</th><th scope="col">Présence moyenne</th><th scope="col"><span className="sr">Fichier</span></th></tr></thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id}>
                    <th scope="row"><span className="tight">{c.sessions ? <Link href={href({ cours: c.id })} scroll={false}>{c.name}</Link> : c.name}{!current && <span className="muted small" style={{ fontWeight: 400 }}>{c.promotion}</span>}</span></th>
                    <td>{c.prof ?? <span className="muted">Aucun prof</span>}</td>
                    <td className="num">{c.sessions ? <Link className="link" href={`/admin/seances?cours=${c.id}`} aria-label={`Voir les ${plural(c.sessions, "séance")} de ${c.name}`}>{c.sessions}</Link> : <span className="muted">0</span>}</td>
                    <td>{c.sessions ? <Meter present={c.present} total={c.total} /> : <span className="muted">Aucune séance clôturée</span>}</td>
                    <td className="end">{c.sessions > 0 && <a className="btn go" href={`/export/${c.id}`} aria-label={`Fichier Excel de ${c.name}, ${c.promotion}`}><Icon name="down" size={18} />Excel</a>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty"><p>{needle ? `Aucun cours ne correspond à « ${q} ».` : "Aucun cours pour le moment."}</p></div>}
      </section>
      {book && (
        <section className="card flush">
          <div className="tight" style={{ padding: "10px 20px 8px" }}>
            <h2>{fileName({ course: book.name, promotion: book.promotion })}</h2>
            <p className="muted small">{book.sessions.length > DAYS ? `Aperçu : les ${DAYS} dernières séances sur ${book.sessions.length}` : "Aperçu du fichier"}. P : présent, A : absent</p>
          </div>
          <div className="scroll">
            <table className="table compact" style={{ minWidth: 760 }}>
              <thead><tr><th scope="col">Nom</th><th scope="col">Matricule</th>{days.map((s) => <th key={s.id} scope="col" className="mark">{shortDay(s.day)}</th>)}<th scope="col" className="end">Absences</th><th scope="col" className="end">Taux</th></tr></thead>
              <tbody>
                {book.rows.slice(0, ROWS).map((r) => (
                  <tr key={r.id}><th scope="row">{r.name}</th><td className="num muted">{r.matricule}</td>{r.marks.slice(-DAYS).map((m, i) => <Mark key={i} present={m} />)}<td className="end num">{r.absent}</td><td className="end num strong">{percent(r.present, r.present + r.absent)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {book.rows.length > ROWS && <p className="muted small" style={{ padding: "10px 20px 12px" }}>Et {plural(book.rows.length - ROWS, "autre étudiant", "autres étudiants")} dans le fichier.</p>}
        </section>
      )}
    </>
  );
}
