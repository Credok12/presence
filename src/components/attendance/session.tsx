"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { sessionKey, type Past } from "@/lib/attendance/types";
import type { Person } from "@/lib/attendance/view";
import { plural } from "@/lib/text";
import { dayMonth, hourOf } from "@/lib/time";
import { Bar, Missing } from "./app";
import { at, Avatar, go, To, useApp, useSession } from "./context";
import { Count } from "./home";
import { matches, SearchBox } from "./lists";

type Props = { courseId: string; day: string };

function Segments({ labels, value, onChange }: { labels: [string, number][]; value: number; onChange: (i: number) => void }) {
  return (
    <div className="seg" role="group">
      {labels.map(([l, n], i) => <button key={l} type="button" aria-pressed={i === value} onClick={() => onChange(i)}>{l} <span className="num">{n}</span></button>)}
    </div>
  );
}

const how = (p: Person) => (p.mark?.method === "correction" ? "Corrigé" : p.mark?.method === "manuel" ? "À la main" : "");

function Row({ p, children }: { p: Person; children?: React.ReactNode }) {
  return <li><Avatar person={p} /><span className="tight grow"><span className="strong">{p.name}</span><span className="muted small">{p.matricule}</span></span>{children}</li>;
}

/** Pour un étudiant sans QR Code. */
export function FindView({ courseId, day }: Props) {
  const { store } = useApp();
  const s = useSession(courseId, day);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState(0);
  const [said, setSaid] = useState("");
  if (!s) return <Missing />;
  if (s.closedAt) return <SessionDetail courseId={courseId} day={day} />;
  const list = (tab ? s.present : s.missing).filter(matches(q));
  const mark = (p: Person, present: boolean) => {
    if (!present && !window.confirm(`Retirer ${p.name} des présents ?`)) return;
    store.add({ type: "mark", courseId, day, studentId: p.id, present, method: "manuel" });
    setSaid(present ? `${p.name} est présent.` : `${p.name} n’est plus présent.`);
    setQ("");
  };
  return (
    <>
      <Bar title="Chercher un étudiant" sub={`${s.course.name}, ${s.course.promotion}`} back={at("scan", courseId, day)} label="Retour au scan" />
      <SearchBox value={q} onChange={setQ} autoFocus />
      <Segments labels={[["À enregistrer", s.missing.length], ["Enregistrés", s.present.length]]} value={tab} onChange={setTab} />
      <p role="status" className={said ? "alert ok" : "sr"}>{said}</p>
      {list.length ? (
        <ul className="card list">
          {list.map((p) => (
            <Row key={p.id} p={p}>
              {tab ? <><span className="muted small num">{hourOf(p.mark!.at)}</span><button className="btn soft" aria-label={`Retirer ${p.name}`} onClick={() => mark(p, false)}>Retirer</button></>
                : <button className="btn go" aria-label={`${p.name} est présent`} onClick={() => mark(p, true)}>Présent</button>}
            </Row>
          ))}
        </ul>
      ) : (
        <div className="card empty"><p>{q ? `Personne ne correspond à « ${q} ».` : tab ? "Personne n’est encore enregistré." : "Tout le monde est enregistré."}</p></div>
      )}
    </>
  );
}

export function CloseView({ courseId, day }: Props) {
  const { store } = useApp();
  const s = useSession(courseId, day);
  if (!s) return <Missing />;
  if (s.closedAt) return <SessionDetail courseId={courseId} day={day} />;
  const nobody = !s.present.length;
  const close = () => {
    if (nobody && !window.confirm("Personne n’est enregistré. Marquer toute la promotion absente ?")) return;
    store.add({ type: "close", courseId });
    go(at("seance", courseId, day), true);
  };
  const cancel = () => {
    store.add({ type: "cancel", courseId });
    go("/", true);
  };
  return (
    <>
      <Bar title="Fin de la présence" sub={`${s.course.name}, ${s.course.promotion}`} back={at("scan", courseId, day)} label="Retour au scan" />
      <section className="card stack">
        <Count s={s} />
        <Totals present={s.present.length} absent={s.missing.length} />
      </section>
      {nobody ? (
        <p className="alert warn">Personne n’est enregistré. Si la séance a été ouverte par erreur, annulez-la.</p>
      ) : s.missing.length > 0 && (
        <>
          <h2>Seront marqués absents</h2>
          <ul className="card list">{s.missing.map((p) => <Row key={p.id} p={p} />)}</ul>
        </>
      )}
      <div className="foot">
        <p className="note">Après la clôture, plus aucun scan n’est possible. Seul le prof peut corriger un oubli.</p>
        {nobody && <button className="btn main big" onClick={cancel}>Annuler la séance</button>}
        <button className={nobody ? "btn" : "btn main big"} onClick={close}><Icon name="lock" />Clôturer la séance</button>
      </div>
    </>
  );
}

function Totals({ present, absent }: { present: number; absent: number }) {
  return (
    <div className="totals">
      <p className="ok"><b>{present}</b>{present > 1 ? "Présents" : "Présent"}</p>
      <p className="no"><b>{absent}</b>{absent > 1 ? "Absents" : "Absent"}</p>
    </div>
  );
}

/** Qui était là, qui était absent. Le prof peut corriger, le CP non. */
export function SessionDetail({ courseId, day }: Props) {
  const { snap, store } = useApp();
  const s = useSession(courseId, day);
  const [tab, setTab] = useState(0);
  const [edit, setEdit] = useState(false);
  const [q, setQ] = useState("");
  const past = snap.history.find((h) => h.courseId === courseId && h.day === day);
  if (!s) return past ? <Older past={past} /> : <Missing />;
  const prof = snap.user.role === "prof";
  const list = (tab ? s.missing : s.present).filter(matches(q));
  const fix = (p: Person, present: boolean) => {
    store.add({ type: "mark", courseId, day, studentId: p.id, present, method: "correction" });
    setQ("");
  };
  return (
    <>
      <Bar title={s.course.name} sub={`${dayMonth(day)}, ${s.course.promotion}`} back="/?v=seances" label="Retour aux séances" />
      <section className="card stack">
        <div className="row">
          <span className="tile"><Icon name={s.closedAt ? "lock" : "scan"} /></span>
          <span className="tight grow">
            <span className="strong">{s.closedAt ? (s.auto ? "Fermée automatiquement à minuit" : `Clôturée à ${hourOf(s.closedAt)}`) : "En cours"}</span>
            <span className="muted small">Ouverte à {hourOf(s.openedAt)} par {s.openedBy}</span>
          </span>
          {s.waiting && <span className="pill warn">À envoyer</span>}
        </div>
        <Totals present={s.present.length} absent={s.missing.length} />
      </section>
      {!s.closedAt && <To className="btn main big" href={at("scan", courseId, day)}>Continuer la présence</To>}
      <Segments labels={[["Présents", s.present.length], ["Absents", s.missing.length]]} value={tab} onChange={setTab} />
      <SearchBox value={q} onChange={setQ} />
      {list.length ? (
        <ul className="card list">
          {list.map((p) => (
            <Row key={p.id} p={p}>
              {edit ? <button className={tab ? "btn go" : "btn soft danger"} aria-label={`Mettre ${p.name} ${tab ? "présent" : "absent"}`} onClick={() => fix(p, !!tab)}>{tab ? "Mettre présent" : "Mettre absent"}</button>
                : <span className="muted small num end">{how(p) && <span>{how(p)}</span>}{!tab && p.mark && p.mark.method !== "correction" && <span>{hourOf(p.mark.at)}</span>}</span>}
            </Row>
          ))}
        </ul>
      ) : <div className="card empty"><p>{q ? `Personne ne correspond à « ${q} ».` : tab ? "Aucun absent." : "Aucun présent."}</p></div>}
      {s.closedAt && (
        <div className="foot">
          {!prof && <p className="note">Un oubli ? Seul le prof peut corriger la liste.</p>}
          {edit ? <button className="btn main big" onClick={() => setEdit(false)}>Terminer la correction</button> : (
            <div className="row" style={{ gap: 10 }}>
              {prof && <button className="btn big side-btn" onClick={() => setEdit(true)}>Corriger</button>}
              <To className="btn main big" href={at("export", courseId, day)}><Icon name="down" />Exporter en Excel</To>
            </div>
          )}
        </div>
      )}
      <p className="sr" role="status">{plural(s.present.length, "présent")}, {plural(s.missing.length, "absent")}</p>
    </>
  );
}

/** Séance trop ancienne pour être gardée sur le téléphone : ses noms arrivent avec Internet. */
function Older({ past }: { past: Past }) {
  const { snap, store, state } = useApp();
  const { courseId, day } = past;
  useEffect(() => store.want(sessionKey(courseId, day)), [store, courseId, day]);
  const course = snap.courses.find((c) => c.id === courseId)!;
  return (
    <>
      <Bar title={course.name} sub={`${dayMonth(day)}, ${course.promotion}`} back="/?v=seances" label="Retour aux séances" />
      <section className="card stack"><Totals present={past.present} absent={past.total - past.present} /></section>
      <div className="card empty" role="status">
        {state.status === "ok" ? <p>Chargement…</p> : <><p>Il faut Internet pour voir les noms de cette ancienne séance.</p><button className="btn" onClick={() => store.sync()}>Réessayer</button></>}
      </div>
    </>
  );
}
