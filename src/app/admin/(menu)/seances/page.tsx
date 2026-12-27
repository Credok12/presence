import type { Metadata } from "next";
import Link from "next/link";
import { eq, inArray } from "drizzle-orm";
import { DayPicker } from "@/components/day-picker";
import { Icon } from "@/components/icon";
import { SessionTable } from "@/components/session-table";
import { Head, Pager, pageOf, Search } from "@/components/ui";
import { attendanceSessions } from "@/db/schema";
import { courseList } from "@/lib/admin";
import { closeForgotten } from "@/lib/attendance/server";
import { lastDay, sessionCount, sessionRows } from "@/lib/history";
import { requireAdmin } from "@/lib/session";
import { plain, plural } from "@/lib/text";
import { isDay, longDay, shiftDay, todayIs } from "@/lib/time";

export const metadata: Metadata = { title: "Séances" };
const PAGE = 50;
type Query = { d?: string; etat?: string; q?: string; cours?: string; page?: string };
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/** Un jour à la fois ; ou, avec une recherche, toutes les séances d'un cours ou d'une promotion. */
export default async function SessionsPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  closeForgotten();
  const { d, etat, q, cours, page } = await searchParams;
  const today = todayIs();
  const day = d && isDay(d) && d < today ? d : today;
  const needle = plain(String(q ?? ""));
  const search = <Search action="/admin/seances" q={q} label="Cours ou promotion" />;

  if (needle || cours) {
    const courses = courseList().filter((c) => (cours ? c.id === cours : plain(`${c.name} ${c.promotion}`).includes(needle)));
    const where = inArray(attendanceSessions.courseId, courses.map((c) => c.id));
    const total = courses.length ? sessionCount(where) : 0;
    const at = pageOf(page, total, PAGE);
    const title = cours ? [courses[0]?.name, courses[0]?.promotion].filter(Boolean).join(", ") : `« ${q} »`;
    const href = (p: string) => `/admin/seances?${new URLSearchParams({ ...(cours ? { cours } : { q: String(q) }), page: p })}`;
    return (
      <>
        <Head title="Séances" sub={`${title} : ${plural(total, "séance")}`}><Link className="btn" href="/admin/seances"><Icon name="left" />Séances du jour</Link></Head>
        <div className="row" style={{ justifyContent: "flex-end" }}>{search}</div>
        <section className="card flush">
          {total ? <SessionTable rows={sessionRows(where, { limit: PAGE, offset: (at - 1) * PAGE })} dates /> : <div className="empty"><p>{courses.length ? "Aucune séance pour le moment." : `Aucun cours ne correspond à « ${q} ».`}</p></div>}
        </section>
        <Pager page={at} size={PAGE} total={total} href={href} />
      </>
    );
  }

  const all = sessionRows(eq(attendanceSessions.day, day)).reverse();
  const open = all.filter((s) => !s.closedAt);
  const tabs: [string, string, typeof all][] = [["", "Toutes", all], ["ouvertes", "En cours", open], ["closes", "Clôturées", all.filter((s) => s.closedAt)]];
  const current = tabs.find(([k]) => k === etat) ?? tabs[0];
  const link = (day: string, etat = "") => `/admin/seances?${new URLSearchParams({ d: day, ...(etat && { etat }) })}`;
  const weekday = (day: string) => cap(longDay(day).split(" ")[0]);
  const [before, after] = [shiftDay(day, -1), shiftDay(day, 1)];
  const last = all.length ? null : lastDay(day);
  return (
    <>
      <Head title="Séances" sub={`${cap(longDay(day))} ${day.slice(0, 4)}`}>
        <div className="days">
          <Link className="btn" href={link(before)}><Icon name="left" />{weekday(before)}</Link>
          <DayPicker day={day} max={today} />
          {day < today && <Link className="btn" href={link(after)}>{weekday(after)}<Icon name="right" /></Link>}
        </div>
      </Head>
      <div className="row wrap between">
        <nav className="chips" aria-label="État">
          {tabs.map(([k, l, rows]) => <Link key={k} className="chip" href={link(day, k)} aria-current={k === current[0] ? "true" : undefined}>{l}&nbsp;<span className="num">{rows.length}</span></Link>)}
        </nav>
        {search}
      </div>
      <section className="card flush">
        {current[2].length ? <SessionTable rows={current[2]} /> : (
          <div className="empty">
            <p>{all.length ? "Aucune séance ici." : day === today ? "Aucune séance aujourd’hui pour le moment." : "Aucune séance ce jour-là."}</p>
            {last && <Link className="btn" href={link(last)}>Voir la dernière séance, {longDay(last)}</Link>}
          </div>
        )}
      </section>
    </>
  );
}
