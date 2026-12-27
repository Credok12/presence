import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { Icon } from "@/components/icon";
import { Head } from "@/components/ui";
import { attendanceSessions } from "@/db/schema";
import { closeForgotten } from "@/lib/attendance/server";
import { how } from "@/lib/excel";
import { sessionBook, takenBy } from "@/lib/history";
import { requireAdmin } from "@/lib/session";
import { percent } from "@/lib/text";
import { hourOf, longDay } from "@/lib/time";

export const metadata: Metadata = { title: "Séance" };

/** Consultation seulement : c'est le prof qui corrige. */
export default async function SessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ f?: string }> }) {
  await requireAdmin();
  closeForgotten();
  const { id } = await params;
  const { f } = await searchParams;
  const s = sessionBook(eq(attendanceSessions.id, id));
  if (!s) notFound();
  const present = s.rows.filter((r) => r.present);
  const absent = s.rows.filter((r) => !r.present);
  const tabs: [string, string, typeof s.rows][] = [["", "Tous", s.rows], ["presents", "Présents", present], ["absents", "Absents", absent]];
  const current = (s.closedAt && tabs.find(([k]) => k === f)) || tabs[0];
  return (
    <>
      <Head title={s.course} sub={`${s.promotion}, ${longDay(s.day)} ${s.day.slice(0, 4)}`}>
        <Link className="btn" href={`/admin/seances?d=${s.day}`}><Icon name="left" />Séances du jour</Link>
        {s.closedAt && <a className="btn main" href={`/export/${s.courseId}?d=${s.day}`}><Icon name="down" />Excel</a>}
      </Head>
      <div className="stats">
        <div className="card stat"><span className="tile"><Icon name={s.closedAt ? "lock" : "scan"} /></span><span className="tight"><span className="strong">{s.closedAt ? (s.auto ? "Fermée à minuit" : `Clôturée à ${hourOf(s.closedAt)}`) : "En cours"}</span><span className="muted small">Ouverte à {hourOf(s.openedAt)} par {takenBy(s)}</span></span></div>
        <div className="card stat"><span className="tile ok"><Icon name="check" /></span><span className="muted small">Présents<b className="ink">{s.present} / {s.total}</b></span></div>
        {s.closedAt && <div className="card stat"><span className="tile"><Icon name="chart" /></span><span className="muted small">Taux de présence<b className="ink">{percent(s.present, s.total)}</b></span></div>}
      </div>
      {s.closedAt && (
        <nav className="chips" aria-label="Présence">
          {tabs.map(([k, l, rows]) => <Link key={k} className="chip" href={`/admin/seances/${s.id}${k && `?f=${k}`}`} aria-current={k === current[0] ? "true" : undefined}>{l}&nbsp;<span className="num">{rows.length}</span></Link>)}
        </nav>
      )}
      <section className="card flush">
        {current[2].length ? (
          <div className="scroll">
            <table className="table" style={{ minWidth: 640 }}>
              <thead><tr><th scope="col">Étudiant</th><th scope="col">Matricule</th><th scope="col">Présence</th><th scope="col">Heure</th><th scope="col">Enregistré</th></tr></thead>
              <tbody>
                {current[2].map((r) => (
                  <tr key={r.id}>
                    <th scope="row"><Link href={`/admin/etudiants/${r.id}`}>{r.name}</Link></th>
                    <td className="num muted">{r.matricule}</td>
                    <td><span className={r.present ? "pill ok" : "pill no"}>{r.present ? "Présent" : "Absent"}</span></td>
                    <td className="num">{r.present && r.method !== "correction" ? hourOf(r.at) : ""}</td>
                    <td className="muted">{how(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty"><p>{s.closedAt ? "Personne." : "Personne n’est encore enregistré."}</p></div>}
      </section>
    </>
  );
}
