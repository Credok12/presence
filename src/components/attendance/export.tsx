"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { Mark } from "@/components/ui";
import { historyOf } from "@/lib/attendance/view";
import { plural } from "@/lib/text";
import { dayMonth, longDay, shortDay } from "@/lib/time";
import { Bar, Missing } from "./app";
import { at, useApp } from "./context";

type Preview = { name: string; days: string[]; rows: { id: string; name: string; marks: (boolean | null)[]; absent: number }[]; more: number };

/** Enregistre le fichier sur le téléphone. Renvoie un message si ce n'est pas possible. */
async function download(url: string) {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store" });
  } catch {
    return "Il faut Internet pour créer le fichier.";
  }
  if (res.redirected) return "Votre session est terminée. Reconnectez-vous.";
  if (!res.ok) return res.status === 404 ? "Ce cours ne vous est plus attribué." : "Le fichier n’a pas pu être créé. Réessayez.";
  const name = decodeURIComponent(res.headers.get("content-disposition")?.match(/filename\*=UTF-8''(.+)$/)?.[1] ?? "presences.xlsx");
  const href = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
  return "";
}

function Choice({ on, title, sub, pick }: { on: boolean; title: string; sub: string; pick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} className="card choice" onClick={pick}>
      <span className="tight grow"><span className="strong">{title}</span><span className="muted small">{sub}</span></span>
      <span className="check">{on && <Icon name="check" size={16} width={2.6} />}</span>
    </button>
  );
}

/** Un fichier par cours. `day` vient de la séance depuis laquelle on exporte. */
export function ExportView({ courseId, day }: { courseId: string; day: string | null }) {
  const { snap, state, store, now } = useApp();
  const [whole, setWhole] = useState(true);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const course = snap.courses.find((c) => c.id === courseId);
  const list = historyOf(snap, state.events, now).filter((s) => s.course.id === courseId && s.closedAt);
  const one = day ? list.find((s) => s.day === day) : undefined;
  const count = list.length;
  const waiting = state.events.length;
  useEffect(() => {
    if (!count || waiting) return;
    let stop = false;
    fetch(`/export/${courseId}?apercu=1`, { cache: "no-store" })
      .then((r) => (r.ok && !r.redirected ? r.json() : null))
      .then((p) => !stop && p && setPreview(p))
      .catch(() => {});
    return () => void (stop = true);
  }, [courseId, count, waiting]);
  if (!course) return <Missing />;
  const save = async () => {
    setBusy(true);
    setSaid(null);
    // Le fichier est fait par le serveur : il doit d'abord avoir tout reçu.
    await store.sync();
    const late = store.get().events.some((e) => e.courseId === courseId);
    const problem = late ? "Des présences de ce cours attendent Internet. Le fichier serait incomplet." : await download(`/export/${courseId}${whole || !one ? "" : `?d=${one.day}`}`);
    setSaid(problem ? { ok: false, text: problem } : { ok: true, text: "Fichier enregistré sur votre téléphone." });
    setBusy(false);
  };
  const first = list.at(-1);
  return (
    <>
      <Bar title="Exporter" sub={`${course.name}, ${course.promotion}`} back={one ? at("seance", courseId, one.day) : `/?v=seances&c=${courseId}`} />
      {!count ? <div className="card empty"><p>Le fichier sera prêt après la première séance clôturée.</p></div> : (
        <>
          <div role="radiogroup" aria-label="Contenu du fichier" className="stack" style={{ gap: 8 }}>
            {one && <Choice on={!whole} title="Cette séance" sub={longDay(one.day).replace(/^./, (c) => c.toUpperCase())} pick={() => setWhole(false)} />}
            <Choice on={whole || !one} title="Tout le cours" sub={`${plural(count, "séance")} depuis le ${dayMonth(first!.day)}`} pick={() => setWhole(true)} />
          </div>
          {preview && (whole || !one) && (
            <section className="stack" style={{ gap: 10 }}>
              <h2 className="muted">{preview.name}</h2>
              <div className="card flush">
                <table className="table sheet-preview">
                  <thead><tr><th scope="col">Étudiant</th>{preview.days.map((d) => <th key={d} scope="col">{shortDay(d)}</th>)}<th scope="col" className="end">Absences</th></tr></thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.id}><th scope="row">{r.name}</th>{r.marks.map((m, i) => <Mark key={i} present={m} />)}<td className="end num strong">{r.absent}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted small">{preview.more ? `Et ${plural(preview.more, "autre étudiant", "autres étudiants")}. ` : ""}P : présent, A : absent</p>
            </section>
          )}
        </>
      )}
      <div className="foot">
        {said && <p role="status" className={said.ok ? "alert ok" : "alert warn"}>{said.text}</p>}
        {count > 0 && <button className="btn main big" disabled={busy} onClick={save}><Icon name="down" />{busy ? "Un instant…" : "Télécharger le fichier Excel"}</button>}
      </div>
    </>
  );
}
