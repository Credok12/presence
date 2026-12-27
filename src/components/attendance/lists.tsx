"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { useCentered } from "@/components/use-centered";
import { historyOf } from "@/lib/attendance/view";
import { percent, plain, plural } from "@/lib/text";
import { dayMonth, dayOf, monday, shortWeekday } from "@/lib/time";
import { at, Avatar, To, useApp } from "./context";

export function SearchBox({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="search" style={{ flex: "none" }}>
      <Icon name="search" size={19} />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Nom ou matricule" placeholder="Nom ou matricule" autoComplete="off" autoFocus={autoFocus} />
    </div>
  );
}
export const matches = (q: string) => {
  const words = plain(q).split(" ");
  return (s: { name: string; matricule: string }) => {
    const text = `${plain(s.name)} ${s.matricule.toLowerCase()}`;
    return words.every((w) => text.includes(w));
  };
};

const PAGE = 40;

/** Historique : toutes les séances, ou celles d'un cours. */
export function Sessions({ courseId }: { courseId: string }) {
  const { snap, state, now } = useApp();
  const [shown, setShown] = useState(PAGE);
  const all = useMemo(() => historyOf(snap, state.events, now), [snap, state.events, now]);
  const course = snap.courses.find((c) => c.id === courseId);
  const list = course ? all.filter((s) => s.course.id === course.id) : all;
  const today = dayOf(now);
  const chips = useCentered(courseId);
  const label = (d: string) => (d === today ? "Aujourd’hui" : monday(d) === monday(today) ? "Cette semaine" : `Semaine du ${dayMonth(monday(d))}`);
  const groups = new Map<string, typeof list>();
  for (const s of list.slice(0, shown)) groups.set(label(s.day), [...(groups.get(label(s.day)) ?? []), s]);
  const several = new Set(snap.courses.map((c) => c.name)).size < snap.courses.length;
  return (
    <>
      <h1>Séances</h1>
      {snap.courses.length > 1 && (
        <nav ref={chips} className="chips slide" aria-label="Cours">
          <To className="chip" href="/?v=seances" aria-current={course ? undefined : "true"}>Toutes</To>
          {snap.courses.map((c) => <To key={c.id} className="chip" href={`/?v=seances&c=${c.id}`} aria-current={c.id === course?.id ? "true" : undefined}>{c.name}{several ? `, ${c.promotion}` : ""}</To>)}
        </nav>
      )}
      {course && list.some((s) => s.closedAt) && <To className="btn" href={`/?v=export&c=${course.id}`}><Icon name="down" />Exporter ce cours en Excel</To>}
      {!list.length && <div className="card empty"><p>Aucune séance pour le moment.</p></div>}
      {[...groups].map(([title, rows]) => (
        <section key={title} className="stack" style={{ gap: 10 }}>
          <h2 className="muted">{title}</h2>
          <div className="card list">
            {rows.map((s) => (
              <To key={s.course.id + s.day} href={at(s.closedAt ? "seance" : "scan", s.course.id, s.day)}>
                <span className="tile day"><b>{s.day.slice(8)}</b>{shortWeekday(s.day)}</span>
                <span className="tight grow">
                  <span className="strong">{s.course.name}</span>
                  <span className="muted small">{s.course.promotion}</span>
                  {s.waiting ? <span className="small warn-ink">À envoyer</span> : !s.closedAt ? <span className="small ok-ink">En cours</span> : <span className="muted small">Prise par {s.by}</span>}
                </span>
                <span className="tight end num"><span className="strong">{s.present} / {s.total}</span><span className="muted small">{s.closedAt ? percent(s.present, s.total) : ""}</span></span>
              </To>
            ))}
          </div>
        </section>
      ))}
      {list.length > shown && <button className="btn" onClick={() => setShown(shown + PAGE)}>Voir les séances plus anciennes</button>}
    </>
  );
}

export function Students({ promotionId }: { promotionId: string }) {
  const { snap } = useApp();
  const [q, setQ] = useState("");
  const promotions = [...new Map(snap.courses.map((c) => [c.promotionId, c.promotion]))];
  const current = promotions.find(([id]) => id === promotionId)?.[0] ?? promotions[0]?.[0];
  const list = (snap.students[current] ?? []).filter(matches(q));
  if (!current) return (<><h1>Étudiants</h1><div className="card empty"><p>Aucune promotion ne vous est attribuée.</p></div></>);
  return (
    <>
      <h1>Étudiants</h1>
      <nav className="chips" aria-label="Promotion">
        {promotions.map(([id, name]) => <To key={id} className="chip" href={`/?v=etudiants&p=${id}`} aria-current={id === current ? "true" : undefined}>{name}</To>)}
      </nav>
      <SearchBox value={q} onChange={setQ} />
      <div className="row between muted small"><p role="status">{plural(list.length, "étudiant")}</p>{Object.keys(snap.rates).length > 0 && <p>Présence</p>}</div>
      {list.length > 0 && (
        <ul className="card list">
          {list.map((s) => <li key={s.id}><Avatar person={s} /><span className="tight grow"><span className="strong">{s.name}</span><span className="muted small">{s.matricule}</span></span>{snap.rates[s.id] && <Rate of={snap.rates[s.id]} />}</li>)}
        </ul>
      )}
    </>
  );
}

function Rate({ of: [present, total] }: { of: [number, number] }) {
  return <span className="num strong" title={`${present} sur ${plural(total, "séance")}`}>{percent(present, total)}</span>;
}
