import { dayOf, endOfDay } from "../time";
import { sessionKey, type Course, type Event, type Method, type Session, type Snapshot, type Student } from "./types";

export type Mark = { present: boolean; at: number; method: Method };
export type Person = Pick<Student, "id" | "name" | "matricule"> & { photo: number; mark?: Mark };
export type SessionView = {
  course: Course;
  day: string;
  openedAt: number;
  openedBy: string;
  closedAt: number | null;
  auto: boolean;
  /** Des changements attendent Internet. */
  waiting: boolean;
  people: Person[];
  present: Person[];
  /** Pas encore enregistrés tant que la séance est ouverte, absents ensuite. */
  missing: Person[];
};

/** Séance telle que le téléphone doit la montrer : données du serveur + ce qui attend d'être envoyé. */
export function viewSession(snap: Snapshot, events: Event[], courseId: string, day: string, now: number): SessionView | null {
  const course = snap.courses.find((c) => c.id === courseId);
  if (!course) return null;
  const base = snap.sessions[sessionKey(courseId, day)];
  const pending = events.filter((e) => e.courseId === courseId && e.day === day);
  let head: Pick<Session, "openedAt" | "openedBy" | "closedAt" | "auto"> | undefined = base && { openedAt: base.openedAt, openedBy: base.openedBy, closedAt: base.closedAt, auto: base.auto };
  const marks = new Map<string, Mark>(base?.rows.map(([id, p, at, method]) => [id, { present: !!p, at, method }]));
  for (const e of pending) {
    if (e.type === "cancel") {
      head = undefined;
      marks.clear();
      continue;
    }
    head ??= { openedAt: e.at, openedBy: snap.user.name, closedAt: null, auto: false };
    if (e.type === "close") head = { ...head, closedAt: head.closedAt ?? e.at };
    if (e.type === "mark" && e.studentId) {
      const m = marks.get(e.studentId);
      if (!m || m.method === "cloture" || m.at < e.at) marks.set(e.studentId, { present: !!e.present, at: e.at, method: e.method ?? "manuel" });
    }
  }
  if (!head) return null;
  if (!head.closedAt && day < dayOf(now)) head = { ...head, closedAt: endOfDay(day), auto: true };

  const roster: Person[] = (snap.students[course.promotionId] ?? []).map(({ id, name, matricule, photo }) => ({ id, name, matricule, photo }));
  // Séance clôturée par le serveur : sa liste ne bouge plus, même si la promotion change ensuite.
  const fixed = base?.closedAt ? new Set(base.rows.map((r) => r[0])) : null;
  const people = [
    ...roster.filter((s) => !fixed || fixed.has(s.id) || marks.has(s.id)),
    ...(base?.others ?? []).map((s) => ({ ...s, photo: 0 })),
  ].map((s) => ({ ...s, mark: marks.get(s.id) }));
  if (base?.others.length) people.sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return {
    course,
    day,
    ...head,
    waiting: pending.length > 0,
    people,
    present: people.filter((p) => p.mark?.present),
    missing: people.filter((p) => !p.mark?.present),
  };
}

export function allSessions(snap: Snapshot, events: Event[], now: number) {
  const keys = new Set([...Object.keys(snap.sessions), ...events.map((e) => sessionKey(e.courseId, e.day))]);
  return [...keys]
    .map((k) => viewSession(snap, events, k.split("/")[0], k.split("/")[1], now))
    .filter((s): s is SessionView => !!s && !(s.auto && !s.present.length))
    .sort((a, b) => b.day.localeCompare(a.day) || b.openedAt - a.openedAt);
}

export type Line = { course: Course; day: string; openedAt: number; closedAt: number | null; auto: boolean; by: string; present: number; total: number; waiting: boolean };

/** Historique complet : les séances détaillées sur ce téléphone, puis toutes les autres. */
export function historyOf(snap: Snapshot, events: Event[], now: number): Line[] {
  const past = new Map(snap.history.map((h) => [sessionKey(h.courseId, h.day), h]));
  const lines: Line[] = allSessions(snap, events, now).map((s) => ({
    course: s.course, day: s.day, openedAt: s.openedAt, closedAt: s.closedAt, auto: s.auto, waiting: s.waiting,
    by: past.get(sessionKey(s.course.id, s.day))?.by ?? (s.openedBy === snap.user.name ? "vous" : s.openedBy),
    present: s.present.length,
    total: s.people.length,
  }));
  const detailed = new Set([...Object.keys(snap.sessions), ...events.map((e) => sessionKey(e.courseId, e.day))]);
  for (const [key, h] of past) {
    const course = snap.courses.find((c) => c.id === h.courseId);
    if (course && !detailed.has(key)) lines.push({ ...h, course, waiting: false });
  }
  return lines.sort((a, b) => b.day.localeCompare(a.day) || b.openedAt - a.openedAt);
}

export type ScanResult =
  | { kind: "ok"; person: Person }
  | { kind: "already"; person: Person }
  | { kind: "other"; name: string; promotion: string }
  | { kind: "unknown" };

/** À qui appartient le QR Code dont voici l'empreinte ? */
export function findScan(snap: Snapshot, view: SessionView, qr: string): ScanResult {
  for (const [promotionId, list] of Object.entries(snap.students)) {
    const s = list.find((x) => x.qr === qr);
    if (!s) continue;
    const person = view.people.find((p) => p.id === s.id);
    if (!person || promotionId !== view.course.promotionId)
      return { kind: "other", name: s.name, promotion: snap.courses.find((c) => c.promotionId === promotionId)?.promotion ?? "une autre promotion" };
    return { kind: person.mark?.present ? "already" : "ok", person };
  }
  return { kind: "unknown" };
}
