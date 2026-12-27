import { dayOf } from "../time";
import type { Event, Snapshot, SyncRequest, SyncResponse } from "./types";

type Versions = SyncRequest["have"];
type Refused = { id: string; reason: string };
export type State = {
  /** Les données du téléphone ont été lues. */
  ready: boolean;
  snap: Snapshot | null;
  /** Ce qui attend d'être envoyé, dans l'ordre. */
  events: Event[];
  refused: Refused[];
  status: "ok" | "offline" | "login";
  /** Faux si le navigateur refuse de garder les données (navigation privée). */
  durable: boolean;
};
export type NewEvent = Omit<Event, "id" | "at" | "day"> & { day?: string };

const BATCH = 500;
const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });

/** Une base par compte : deux personnes sur le même téléphone ne se mélangent pas. */
function openDb(userId: string) {
  const r = indexedDB.open(`presence-${userId}`, 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore("kv");
    r.result.createObjectStore("events", { autoIncrement: true });
  };
  return req(r);
}

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

function merge(prev: Snapshot | null, had: Versions, res: SyncResponse) {
  const snap: Snapshot = {
    user: res.user,
    courses: res.courses,
    students: {},
    sessions: {},
    history: "same" in res.history ? prev!.history : res.history.list,
    rates: "same" in res.rates ? prev!.rates : res.rates.map,
  };
  const versions: Versions = {
    students: {},
    sessions: {},
    history: "same" in res.history ? had.history : res.history.v,
    rates: "same" in res.rates ? had.rates : res.rates.v,
  };
  for (const [k, x] of Object.entries(res.students)) {
    snap.students[k] = "same" in x ? prev!.students[k] : x.list;
    versions.students[k] = "same" in x ? had.students[k] : x.v;
  }
  for (const [k, x] of Object.entries(res.sessions)) {
    snap.sessions[k] = "same" in x ? prev!.sessions[k] : x.session;
    versions.sessions[k] = "same" in x ? had.sessions[k] : x.v;
  }
  return { snap, versions };
}

export function createStore(userId: string) {
  let state: State = { ready: false, snap: null, events: [], refused: [], status: "ok", durable: true };
  let versions: Versions = { students: {}, sessions: {} };
  let idb: IDBDatabase | null = null;
  let writing: Promise<unknown> = Promise.resolve();
  let running: Promise<void> | null = null;
  let again = false;
  let wanted: string[] = [];
  const listeners = new Set<() => void>();
  const set = (patch: Partial<State>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };

  const loading = (async () => {
    try {
      idb = await openDb(userId);
      const t = idb.transaction(["kv", "events"]);
      const [saved, refused, events] = await Promise.all([
        req(t.objectStore("kv").get("snapshot")) as Promise<{ snap: Snapshot; versions: Versions } | undefined>,
        req(t.objectStore("kv").get("refused")) as Promise<Refused[] | undefined>,
        req(t.objectStore("events").getAll()) as Promise<Event[]>,
      ]);
      if (saved) versions = saved.versions;
      set({ ready: true, snap: saved ? { ...saved.snap, history: saved.snap.history ?? [], rates: saved.snap.rates ?? {} } : null, refused: refused ?? [], events });
    } catch {
      idb = null;
      set({ ready: true, durable: false });
    }
  })();

  async function pass() {
    await loading;
    await writing;
    let keys: IDBValidKey[] = [];
    let batch = state.events.slice(0, BATCH);
    if (idb) {
      const s = idb.transaction("events").objectStore("events");
      [keys, batch] = await Promise.all([req(s.getAllKeys(null, BATCH)), req(s.getAll(null, BATCH)) as Promise<Event[]>]);
    }
    const body: SyncRequest = { user: userId, now: Date.now(), events: batch, have: versions, want: wanted };
    let res: Response;
    try {
      res = await fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
    } catch {
      return set({ status: "offline" });
    }
    if (res.status === 401 || res.status === 409) return set({ status: "login" });
    if (!res.ok) return set({ status: "offline" });
    let data: SyncResponse;
    try {
      data = await res.json();
    } catch {
      return set({ status: "offline" });
    }
    const next = merge(state.snap, versions, data);
    const refused = data.refused.length ? [...state.refused, ...data.refused].slice(-50) : state.refused;
    if (idb) {
      // Tout ou rien : un événement n'est retiré que si la réponse est bien gardée.
      const t = idb.transaction(["kv", "events"], "readwrite");
      t.objectStore("kv").put(next, "snapshot");
      t.objectStore("kv").put(refused, "refused");
      keys.forEach((k) => t.objectStore("events").delete(k));
      try {
        await done(t);
      } catch {
        return set({ durable: false });
      }
    }
    versions = next.versions;
    const sent = new Set(batch.map((e) => e.id));
    set({ snap: next.snap, refused, status: "ok", events: state.events.filter((e) => !sent.has(e.id)) });
    if (state.events.length) again = true;
  }

  const store = {
    get: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    /** Note l'événement sur le téléphone, puis essaie de l'envoyer. */
    add(input: NewEvent) {
      const at = Date.now();
      const e: Event = { id: newId(), at, day: dayOf(at), ...input };
      set({ events: [...state.events, e] });
      writing = writing.then(async () => {
        await loading;
        if (!idb) return;
        try {
          const t = idb.transaction("events", "readwrite");
          t.objectStore("events").add(e);
          await done(t);
        } catch {
          set({ durable: false });
        }
      });
      void store.sync();
    },
    sync(): Promise<void> {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        try {
          do {
            again = false;
            await pass();
          } while (again && state.status === "ok");
        } finally {
          running = null;
        }
      })();
      return running;
    },
    /** Demande une ancienne séance en entier. Elle reste à jour tant que l'application est ouverte. */
    want(key: string) {
      wanted = [key, ...wanted.filter((k) => k !== key)].slice(0, 10);
      if (!state.snap?.sessions[key]) void store.sync();
    },
    clearRefused() {
      set({ refused: [] });
      if (idb) idb.transaction("kv", "readwrite").objectStore("kv").delete("refused");
    },
    /** À la déconnexion : retire les listes, garde ce qui n'est pas encore envoyé. */
    async forget() {
      await loading;
      await writing;
      if (!idb) return;
      const t = idb.transaction("kv", "readwrite");
      t.objectStore("kv").clear();
      await done(t);
      idb.close();
    },
  };
  return store;
}
export type Store = ReturnType<typeof createStore>;
