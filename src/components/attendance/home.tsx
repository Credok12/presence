"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Gauge } from "@/components/gauge";
import { Icon } from "@/components/icon";
import { Face } from "@/components/ui";
import type { Course } from "@/lib/attendance/types";
import { viewSession, type SessionView } from "@/lib/attendance/view";
import { plural } from "@/lib/text";
import { dayOf, hourOf, longDay } from "@/lib/time";
import { at, go, To, useApp } from "./context";

export function Home({ name }: { name: string }) {
  const { snap, state, store, now } = useApp();
  const [chosen, setChosen] = useState<Course | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const today = dayOf(now);
  const cp = snap.user.role === "cp";
  const list = snap.courses.map((c) => ({ c, s: viewSession(snap, state.events, c.id, today, now), n: snap.students[c.promotionId]?.length ?? 0 }));
  const open = list.filter((x) => x.s && !x.s.closedAt);
  const rest = list.filter((x) => !x.s || x.s.closedAt);
  const start = () => {
    if (!chosen) return;
    store.add({ type: "open", courseId: chosen.id });
    dialog.current?.close();
    go(at("scan", chosen.id, dayOf(Date.now())));
  };
  return (
    <>
      <header className="row between">
        <div className="tight"><p className="muted small date">{longDay(today)}</p><h1>Bonjour, {name}</h1></div>
        <Link href="/profil" prefetch={false} aria-label="Mon compte"><Face name={name} large /></Link>
      </header>
      {open.map(({ c, s }) => <Current key={c.id} course={c} s={s!} />)}
      {(rest.length > 0 || !list.length) && <h2>{cp && snap.courses[0] ? `Cours de ${snap.courses[0].promotion}` : "Mes cours"}</h2>}
      {!list.length && <div className="card empty"><p>Aucun cours pour le moment.<br />L’administration les ajoute.</p></div>}
      {rest.length > 0 && (
        <ul className="card list">
          {rest.map(({ c, s, n }) => (
            <li key={c.id}>
              <span className={s ? "tile ok" : "tile"}><Icon name={s ? "check" : "book"} /></span>
              <span className="tight grow">
                <span className="strong">{c.name}</span>
                <span className="muted small">{s?.closedAt ? `Clôturée à ${hourOf(s.closedAt)}, ${s.present.length} sur ${s.people.length}` : cp || !n ? plural(n, "étudiant") : c.promotion}</span>
              </span>
              {s ? <To className="btn soft" href={at("seance", c.id, today)} aria-label={`Voir la séance de ${c.name}`}>Voir</To>
                : <button className="btn go" disabled={!n} aria-label={`Commencer ${c.name}`} onClick={() => { setChosen(c); dialog.current?.showModal(); }}>Commencer</button>}
            </li>
          ))}
        </ul>
      )}
      <dialog ref={dialog} className="dialog" aria-labelledby="start-title">
        <h2 id="start-title">Commencer la présence ?</h2>
        <p className="muted">{chosen?.name}, {chosen?.promotion}. La séance reste ouverte jusqu’à la clôture, ou jusqu’à minuit.</p>
        <button className="btn main big" onClick={start}>Commencer</button>
        <button className="btn soft" onClick={() => dialog.current?.close()}>Annuler</button>
      </dialog>
    </>
  );
}

function Current({ course, s }: { course: Course; s: SessionView }) {
  return (
    <section className="card stack current" aria-label={`Séance en cours : ${course.name}`}>
      <div className="row between">
        <div className="tight"><h2>{course.name}</h2><p className="muted small">{course.promotion}</p></div>
        <span className="pill ok">En cours</span>
      </div>
      <Count s={s} />
      <p className="muted small" style={{ textAlign: "center" }}>Ouverte à {hourOf(s.openedAt)} par {s.openedBy}, à clôturer avant minuit</p>
      <To className="btn main big" href={at("scan", course.id, s.day)}><Icon name="scan" size={22} />Continuer la présence</To>
    </section>
  );
}

/** Le compteur en traits, avec le nombre au milieu. */
export function Count({ s }: { s: SessionView }) {
  return (
    <div className="gauge">
      <Gauge total={s.people.length} on={s.present.length} label={`${s.present.length} présents sur ${s.people.length}`} width={250} />
      <p aria-hidden><b>{s.present.length}</b><span className="muted small">sur {plural(s.people.length, "étudiant")}</span></p>
    </div>
  );
}
