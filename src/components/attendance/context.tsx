"use client";

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { keepPhotos, photoUrl, prepareOffline } from "@/lib/attendance/offline";
import { createStore, type State, type Store } from "@/lib/attendance/store";
import type { Snapshot } from "@/lib/attendance/types";
import { viewSession, type SessionView } from "@/lib/attendance/view";
import { dayOf } from "@/lib/time";
import { initials } from "@/lib/text";

type Value = { store: Store; state: State; snap: Snapshot; now: number };
export const Ctx = createContext<Value | null>(null);
export const useApp = () => useContext(Ctx)!;

const EMPTY: State = { ready: false, snap: null, events: [], refused: [], status: "ok", durable: true };

export function useStore(userId: string) {
  const [store, setStore] = useState<Store | null>(null);
  const [now, setNow] = useState(0);
  // Le téléphone n'est lu qu'après l'affichage : le serveur ne connaît pas ces données.
  useEffect(() => {
    const s = createStore(userId);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStore(s);
    setNow(Date.now());
    void s.sync();
    const sync = () => {
      setNow(Date.now());
      if (document.visibilityState === "visible") void s.sync();
    };
    // Toutes les 20 secondes si une séance est ouverte ou si quelque chose attend, sinon toutes les 2 minutes.
    let ticks = 0;
    const timer = setInterval(() => {
      const { snap, events } = s.get();
      const open = snap && Object.values(snap.sessions).some((x) => !x.closedAt);
      if (events.length || open || ++ticks % 6 === 0) sync();
      else setNow(Date.now());
    }, 20_000);
    addEventListener("online", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [userId]);
  const state = useSyncExternalStore(store?.subscribe ?? (() => () => {}), () => store?.get() ?? EMPTY, () => EMPTY);

  const students = state.snap?.students;
  const online = state.status === "ok" && !!state.snap;
  useEffect(() => {
    if (!online) return;
    // Le lecteur de QR Code est chargé d'avance, il fait partie des fichiers gardés.
    import("jsqr").then(prepareOffline).catch(() => {});
  }, [online]);
  useEffect(() => {
    if (online && students) keepPhotos({ students } as Snapshot).catch(() => {});
  }, [online, students]);
  return { store, state, now };
}

/** Séance d'un cours, telle qu'elle est maintenant sur ce téléphone. */
export function useSession(courseId: string, day?: string): SessionView | null {
  const { snap, state, now } = useApp();
  return useMemo(() => viewSession(snap, state.events, courseId, day || dayOf(now), now), [snap, state.events, courseId, day, now]);
}

/** Change d'écran sans rien demander au serveur. */
export function go(href: string, replace = false) {
  window.history[replace ? "replaceState" : "pushState"](null, "", href);
}
export const at = (v: string, courseId: string, day: string) => `/?v=${v}&c=${courseId}&d=${day}`;

export function To({ href, ...props }: { href: string } & React.ComponentProps<"a">) {
  return <a href={href} {...props} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(href); }} />;
}

export function Avatar({ person, className = "face" }: { person: { id: string; name: string; photo: number }; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!person.photo || broken) return <span aria-hidden className={className}>{initials(person.name)}</span>;
  // eslint-disable-next-line @next/next/no-img-element -- photo privée, déjà petite et gardée hors ligne
  return <img className={className} src={photoUrl(person.id, person.photo)} alt="" loading="lazy" onError={() => setBroken(true)} />;
}
