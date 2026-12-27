"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Icon } from "@/components/icon";
import { StaffTabs } from "@/components/nav";
import { plural } from "@/lib/text";
import { dayOf } from "@/lib/time";
import { Ctx, go, To, useApp, useStore } from "./context";
import { ExportView } from "./export";
import { Home } from "./home";
import { Sessions, Students } from "./lists";
import { ScanView } from "./scan";
import { CloseView, FindView, SessionDetail } from "./session";

const TITLE: Record<string, string> = { scan: "Scanner", chercher: "Chercher un étudiant", cloture: "Fin de la présence", seance: "Séance", export: "Exporter", seances: "Séances", etudiants: "Étudiants" };
const TABS = ["", "seances", "etudiants"];

export function StaffApp({ userId, userName }: { userId: string; userName: string }) {
  const params = useSearchParams();
  const { store, state, now } = useStore(userId);
  const v = params.get("v") ?? "";
  const course = params.get("c") ?? "";
  const key = `${v}/${course}/${params.get("d")}`;
  useEffect(() => {
    document.title = TITLE[v] ? `${TITLE[v]} · Présence` : "Présence";
    window.scrollTo(0, 0);
  }, [v, key]);

  if (!store || !state.ready || (!state.snap && state.status === "ok")) return <main className="phone" aria-busy><p className="empty" role="status">Chargement…</p></main>;
  if (!state.snap)
    return (
      <main className="phone">
        <h1>Présence</h1>
        <div className="card empty">
          {state.status === "login" ? (
            <><p>Votre session est terminée.</p><a className="btn main" href="/connexion">Se connecter</a></>
          ) : (
            <><p>Connectez-vous à Internet une première fois, pour télécharger vos cours et vos étudiants.</p><button className="btn main" onClick={() => store.sync()}>Réessayer</button></>
          )}
        </div>
      </main>
    );

  const day = params.get("d") || dayOf(now);
  const tab = TABS.includes(v);
  return (
    <Ctx value={{ store, state, snap: state.snap, now }}>
      {v === "scan" ? (
        <ScanView key={key} courseId={course} day={day} />
      ) : (
        <main className="phone" data-tabs={tab || undefined}>
          {tab && <Notices />}
          {v === "chercher" ? <FindView courseId={course} day={day} />
            : v === "cloture" ? <CloseView courseId={course} day={day} />
            : v === "seance" ? <SessionDetail key={key} courseId={course} day={day} />
            : v === "export" ? <ExportView key={key} courseId={course} day={params.get("d")} />
            : v === "seances" ? <Sessions key={key} courseId={course} />
            : v === "etudiants" ? <Students promotionId={params.get("p") ?? ""} />
            : <Home name={userName} />}
        </main>
      )}
      {tab && <StaffTabs current={v ? `/?v=${v}` : "/"} go={go} />}
    </Ctx>
  );
}

function Notices() {
  const { state, store } = useApp();
  const waiting = new Set(state.events.map((e) => `${e.courseId}/${e.day}`)).size;
  return (
    <>
      {state.refused.length > 0 && (
        <section role="alert" className="alert stack" style={{ gap: 10 }}>
          <p className="strong">{plural(state.refused.length, "enregistrement refusé", "enregistrements refusés")}</p>
          <ul className="tight">{[...new Set(state.refused.map((r) => r.reason))].map((r) => <li key={r}>{r}</li>)}</ul>
          <button className="btn" style={{ alignSelf: "start" }} onClick={store.clearRefused}>J’ai compris</button>
        </section>
      )}
      {!state.durable && <p className="alert warn">Ce navigateur ne garde rien en mémoire. Restez connecté à Internet, ou quittez la navigation privée.</p>}
      {state.status === "login" && (
        <section className="card row" role="status">
          <span className="tile warn"><Icon name="lock" /></span>
          <span className="tight grow"><span className="strong">Reconnectez-vous</span><span className="muted small">{waiting ? `${plural(waiting, "séance")} à envoyer. Rien n’est perdu.` : "Votre session est terminée."}</span></span>
          <a className="btn go" href="/connexion">Connexion</a>
        </section>
      )}
      {state.status === "offline" && (
        <section className="card row" role="status">
          <span className="tile warn"><Icon name="offline" /></span>
          <span className="tight grow">
            <span className="strong">{waiting ? `${plural(waiting, "séance")} à envoyer` : "Pas d’Internet"}</span>
            <span className="muted small">{waiting ? "L’envoi se fera dès le retour d’Internet." : "Vous pouvez quand même prendre la présence."}</span>
          </span>
        </section>
      )}
    </>
  );
}

/** En-tête des écrans ouverts depuis une séance. */
export function Bar({ title, sub, back, label = "Retour" }: { title: string; sub: string; back: string; label?: string }) {
  return (
    <header className="bar">
      <To href={back} className="round" aria-label={label}><Icon name="left" size={22} /></To>
      <div><h1>{title}</h1><p>{sub}</p></div>
    </header>
  );
}

export function Missing() {
  return (
    <div className="card empty">
      <p>Cette séance n’existe pas sur ce téléphone.</p>
      <To href="/" className="btn main">Retour à l’accueil</To>
    </div>
  );
}
