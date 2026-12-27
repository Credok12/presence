import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { DayBars, PromotionTicks, RateGauge } from "@/components/charts";
import { Icon, type IconName } from "@/components/icon";
import { SessionTable } from "@/components/session-table";
import { Head } from "@/components/ui";
import { db } from "@/db";
import { attendanceSessions, students } from "@/db/schema";
import { accountList, courseList, promotionList } from "@/lib/admin";
import { closeForgotten } from "@/lib/attendance/server";
import { courseRates, dayRates, mostAbsent, sessionCount, sessionRows, type Rate } from "@/lib/history";
import { requireAdmin } from "@/lib/session";
import { plural } from "@/lib/text";
import { dayMonth, longDay, shiftDay, todayIs } from "@/lib/time";

const ROWS = 6;

export default async function AdminHomePage() {
  await requireAdmin();
  closeForgotten();
  const promotions = promotionList();
  const courses = courseList();
  const profs = accountList("prof").length;
  const total = db().select({ n: count() }).from(students).where(eq(students.active, true)).get()!.n;
  const today = todayIs();
  const todays = sessionRows(eq(attendanceSessions.day, today));
  const stats: [string, number, IconName, string][] = [
    ["Étudiants", total, "users", "/admin/etudiants"],
    ["Profs", profs, "id", "/admin/comptes?role=prof"],
    ["CP", accountList("cp").length, "user", "/admin/comptes?role=cp"],
    ["Séances du jour", todays.length, "clock", "/admin/seances"],
  ];

  type Todo = [title: string, sub: string, href: string];
  const todo: Todo[] = [
    ...(promotions.length ? [] : [["Créer une première promotion", "Par exemple L1 Informatique", "/admin/promotions?ajout=promotion"] as Todo]),
    ...(profs ? [] : [["Ajouter un premier prof", "Il recevra un mot de passe provisoire", "/admin/comptes"] as Todo]),
    ...promotions.filter((p) => !p.students).map((p): Todo => [`Ajouter les étudiants de ${p.name}`, "À la main ou avec un fichier Excel", `/admin/etudiants/import?promo=${p.id}`]),
    ...promotions.filter((p) => !p.cp).map((p): Todo => [`Choisir le CP de ${p.name}`, "Il prend la présence quand le prof ne le fait pas", `/admin/promotions?p=${p.id}`]),
    ...courses.filter((c) => !c.profId).map((c): Todo => [`Choisir le prof de ${c.name}`, c.promotion, `/admin/promotions?p=${c.promotionId}&cours=${c.id}`]),
  ];
  const started = sessionCount() > 0;

  return (
    <>
      <Head title="Tableau de bord" sub={longDay(today).replace(/^./, (c) => c.toUpperCase())}>
        <Link className="btn main" href="/admin/etudiants/import"><Icon name="up" />Importer des étudiants</Link>
      </Head>
      <div className="stats">
        {stats.map(([label, n, icon, href]) => (
          <Link key={label} href={href} className="card stat"><span className="tile"><Icon name={icon} /></span><span className="muted small">{label}<b className="ink">{n.toLocaleString("fr-FR")}</b></span></Link>
        ))}
      </div>
      {started && <Numbers today={today} todays={todays} />}
      {(todo.length > 0 || !started) && (
        <section className="stack" style={{ gap: 10 }}>
          <h2>{todo.length ? `À compléter (${todo.length})` : "Tout est prêt"}</h2>
          {todo.length ? (
            <div className="card list">
              {todo.slice(0, 12).map(([t, s, href]) => (
                <Link key={t + href} href={href}><span className="tile warn"><Icon name="plus" /></span><span className="tight grow"><span className="strong">{t}</span><span className="muted small">{s}</span></span><Icon name="right" /></Link>
              ))}
              {todo.length > 12 && <p className="muted small">Et {plural(todo.length - 12, "autre")}.</p>}
            </div>
          ) : (
            <div className="card row"><span className="tile ok"><Icon name="check" width={2.2} /></span><p>Les profs et les CP peuvent commencer à prendre la présence.</p></div>
          )}
        </section>
      )}
    </>
  );
}

function Numbers({ today, todays }: { today: string; todays: ReturnType<typeof sessionRows> }) {
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));
  const week = dayRates(days[0], today);
  const sum = (list: Iterable<Rate>) => [...list].reduce((a, x) => ({ present: a.present + x.present, total: a.total + x.total }), { present: 0, total: 0 });
  const rates = courseRates();
  const courses = courseList();
  const promotions = promotionList()
    .map((p) => ({ id: p.id, name: p.name, ...sum(courses.filter((c) => c.promotionId === p.id).flatMap((c) => rates.get(c.id) ?? [])) }))
    .filter((p) => p.total);
  const absent = mostAbsent(5);
  const recent = todays.length ? todays.slice(0, ROWS) : sessionRows(undefined, { limit: ROWS, offset: 0 });
  const nothing = <p className="muted" style={{ margin: "auto", textAlign: "center" }}>Aucune séance clôturée ces 7 derniers jours.</p>;
  return (
    <>
      <div className="charts">
        <section className="card"><h2>Taux de présence</h2>{week.size ? <RateGauge {...sum(week.values())} /> : nothing}</section>
        <section className="card">
          <div className="tight"><h2>Présence par jour, en %</h2><p className="muted small">Du {dayMonth(days[0])} au {dayMonth(today)}</p></div>
          {week.size ? <DayBars days={days} rates={week} /> : nothing}
        </section>
        <section className="card">
          <div className="tight"><h2>Présence par promotion</h2><p className="muted small">Depuis le début de l’année</p></div>
          {promotions.length ? promotions.slice(0, 6).map((p) => <PromotionTicks key={p.id} {...p} />) : <p className="muted">Aucune séance clôturée.</p>}
          {promotions.length > 6 && <Link className="link" href="/admin/rapports">Voir toutes les promotions</Link>}
        </section>
      </div>
      <div className="board">
        <section className="card flush">
          <div className="row between"><h2>{todays.length ? "Séances du jour" : "Dernières séances"}</h2><Link className="link" href="/admin/seances">{todays.length > ROWS ? `Voir les ${todays.length}` : "Voir l’historique"}</Link></div>
          <SessionTable rows={recent} dates={!todays.length} short />
        </section>
        <section className="card flush">
          <h2>Étudiants souvent absents</h2>
          {absent.length ? (
            <div className="list">
              {absent.map((s) => (
                <Link key={s.id} href={`/admin/etudiants/${s.id}`} title={`${s.absences} absences sur ${s.total} séances`}><span className="tight grow"><span className="strong">{s.name}</span><span className="muted small">{s.promotion}</span></span><span className="red-ink small">{plural(s.absences, "absence")}</span></Link>
              ))}
            </div>
          ) : <div className="empty"><p>Personne n’a trois absences.</p></div>}
        </section>
      </div>
    </>
  );
}
