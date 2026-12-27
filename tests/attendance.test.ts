import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";

const file = path.join(tmpdir(), `presence-test-${process.pid}.db`);
process.env.PRESENCE_DB = file;
after(() => ["", "-wal", "-shm"].forEach((x) => rmSync(file + x, { force: true })));

import { db } from "../src/db";
import { attendances, attendanceSessions, courses, promotions, students, users } from "../src/db/schema";
import { closeForgotten, qrDigest, sync } from "../src/lib/attendance/server";
import type { Event, Snapshot, SyncResponse } from "../src/lib/attendance/types";
import { allSessions, findScan, viewSession } from "../src/lib/attendance/view";
import { dayOf, endOfDay, hourOf, shiftDay } from "../src/lib/time";

const T0 = Date.parse("2027-01-11T06:00:00Z"); // 08:00, heure locale
const min = (n: number) => T0 + n * 60_000;
const DAY = "2027-01-11";

function world() {
  const d = db();
  for (const t of [attendances, attendanceSessions, students, courses, users, promotions]) d.delete(t).run();
  const promo = (name: string) => d.insert(promotions).values({ name, year: "2026-2027" }).returning().get().id;
  const [l1, l2] = [promo("L1"), promo("L2")];
  const user = (name: string, role: "prof" | "cp", promotionId: string | null = null) => {
    const u = d.insert(users).values({ name, login: name, role, promotionId, passwordHash: "x" }).returning().get();
    return { id: u.id, name, role, promotionId };
  };
  const prof = user("Prof", "prof"), other = user("Autre", "prof"), cp = user("CP", "cp", l1);
  const course = d.insert(courses).values({ name: "Algo", promotionId: l1, profId: prof.id }).returning().get().id;
  const student = (n: string, promotionId: string) => d.insert(students).values({ name: n, searchName: n.toLowerCase(), matricule: n, promotionId, qrToken: "T" + n }).returning().get().id;
  const [a, b, c, x] = [student("A", l1), student("B", l1), student("C", l1), student("X", l2)];
  let n = 0;
  const ev = (type: Event["type"], at: number, more: Partial<Event> = {}): Event => ({ id: `e${++n}`, type, courseId: course, day: dayOf(at), at, ...more });
  const mark = (id: string, at: number, more: Partial<Event> = {}) => ev("mark", at, { studentId: id, present: true, method: "qr", ...more });
  const send = (me: typeof prof, events: Event[], now: number, phone = now) => sync(me, { user: me.id, now: phone, events, have: { students: {}, sessions: {} } }, now);
  const state = () => {
    const s = d.select().from(attendanceSessions).all();
    const r = d.select().from(attendances).all();
    return { sessions: s, of: (id: string) => r.find((y) => y.studentId === id)?.present };
  };
  return { l1, l2, prof, other, cp, course, a, b, c, x, ev, mark, send, state };
}
const snap = (r: SyncResponse): Snapshot => ({
  user: r.user, courses: r.courses,
  students: Object.fromEntries(Object.entries(r.students).map(([k, v]) => [k, "list" in v ? v.list : []])),
  sessions: Object.fromEntries(Object.entries(r.sessions).flatMap(([k, v]) => ("session" in v ? [[k, v.session]] : []))),
  history: "list" in r.history ? r.history.list : [],
  rates: "map" in r.rates ? r.rates.map : {},
});

test("heures et jours locaux", () => {
  assert.equal(hourOf(T0), "08:00");
  assert.equal(dayOf(Date.parse("2027-01-10T22:30:00Z")), DAY);
  assert.equal(endOfDay(DAY), Date.parse("2027-01-11T21:59:59Z"));
  assert.equal(shiftDay("2027-03-01", -1), "2027-02-28");
});

test("séance normale : ouverture, scans, clôture, absents", () => {
  const w = world();
  const r = w.send(w.prof, [w.ev("open", min(0)), w.mark(w.a, min(1)), w.mark(w.b, min(2), { method: "manuel" }), w.ev("close", min(5))], min(6));
  assert.deepEqual(r.refused, []);
  const s = w.state();
  assert.equal(s.sessions.length, 1);
  assert.deepEqual([w.a, w.b, w.c].map(s.of), [true, true, false]);
  assert.equal(s.of(w.x), undefined);
});

test("envoyer deux fois la même chose ne crée aucun doublon", () => {
  const w = world();
  const events = [w.ev("open", min(0)), w.mark(w.a, min(1)), w.ev("close", min(5))];
  w.send(w.prof, events, min(6));
  const before = db().select().from(attendances).all();
  assert.deepEqual(w.send(w.prof, events, min(9)).refused, []);
  assert.deepEqual(db().select().from(attendances).all(), before);
});

test("deux téléphones hors ligne : une seule séance", () => {
  const w = world();
  w.send(w.cp, [w.ev("open", min(0)), w.mark(w.a, min(1))], min(60));
  w.send(w.prof, [w.ev("open", min(2)), w.mark(w.a, min(3)), w.mark(w.b, min(3))], min(61));
  const s = w.state();
  assert.equal(s.sessions.length, 1);
  assert.deepEqual([s.of(w.a), s.of(w.b)], [true, true]);
});

test("après la clôture : scan d'avant accepté, scan d'après refusé au CP", () => {
  const w = world();
  w.send(w.prof, [w.ev("open", min(0)), w.ev("close", min(10))], min(10));
  const r = w.send(w.cp, [w.mark(w.a, min(9)), w.mark(w.b, min(11))], min(20));
  assert.equal(r.refused.length, 1);
  assert.match(r.refused[0].reason, /déjà clôturée à 08:10/);
  assert.deepEqual([w.a, w.b].map(w.state().of), [true, false]);
});

test("seul le prof corrige, même un autre jour", () => {
  const w = world();
  w.send(w.prof, [w.ev("open", min(0)), w.mark(w.a, min(1)), w.ev("close", min(5))], min(5));
  const fix = (id: string, present: boolean) => w.mark(id, min(3000), { day: DAY, method: "correction", present });
  assert.match(w.send(w.cp, [fix(w.b, true)], min(3000)).refused[0].reason, /Seul le prof/);
  assert.deepEqual(w.send(w.prof, [fix(w.b, true), fix(w.a, false)], min(3000)).refused, []);
  assert.deepEqual([w.a, w.b].map(w.state().of), [false, true]);
});

test("personne ne touche au cours d'un autre, ni aux étudiants d'une autre promotion", () => {
  const w = world();
  assert.match(w.send(w.other, [w.ev("open", min(0)), w.mark(w.a, min(1))], min(2)).refused[0].reason, /plus attribué/);
  assert.equal(w.state().sessions.length, 0);
  assert.match(w.send(w.prof, [w.mark(w.x, min(1))], min(2)).refused[0].reason, /n’est pas dans L1/);
  assert.deepEqual(Object.keys(w.send(w.other, [], min(2)).students), []);
});

test("minuit : fermeture automatique, séance vide retirée, scan du lendemain refusé", () => {
  const w = world();
  w.send(w.prof, [w.ev("open", min(0)), w.mark(w.a, min(1))], min(2));
  closeForgotten(min(3000));
  const [s] = w.state().sessions;
  assert.equal(s.closedAt, endOfDay(DAY));
  assert.equal(s.closedAuto, true);
  assert.equal(w.state().of(w.b), false);
  assert.match(w.send(w.prof, [w.mark(w.b, min(1500), { day: DAY })], min(1501)).refused[0].reason, /était terminée/);
  const v = world();
  v.send(v.prof, [v.ev("open", min(0))], min(1));
  closeForgotten(min(3000));
  assert.equal(v.state().sessions.length, 0);
});

test("séance d'hier envoyée aujourd'hui : gardée et fermée", () => {
  const w = world();
  assert.deepEqual(w.send(w.prof, [w.ev("open", min(0)), w.mark(w.a, min(1))], min(1500)).refused, []);
  const s = w.state();
  assert.equal(s.sessions[0].closedAuto, true);
  assert.deepEqual([w.a, w.b].map(s.of), [true, false]);
});

test("clôture faite hors ligne, reçue après minuit : la vraie heure est gardée", () => {
  const w = world();
  w.send(w.cp, [w.ev("open", min(0)), w.mark(w.a, min(1))], min(2));
  closeForgotten(min(1500));
  w.send(w.cp, [w.ev("close", min(30))], min(1501));
  const [s] = w.state().sessions;
  assert.deepEqual([s.closedAt, s.closedAuto, s.closedBy], [min(30), false, w.cp.id]);
});

test("horloge du téléphone fausse : l'heure est corrigée", () => {
  const w = world();
  const wrong = min(0) - 3 * 86_400_000;
  w.send(w.prof, [w.ev("open", wrong), w.mark(w.a, wrong + 60_000)], min(2), wrong + 120_000);
  assert.equal(w.state().sessions[0].day, DAY);
  assert.equal(db().select().from(attendances).where(eq(attendances.studentId, w.a)).get()!.at, min(1));
  assert.match(w.send(w.prof, [w.mark(w.b, min(500))], min(3)).refused[0].reason, /heure de ce téléphone/);
});

test("annuler une séance ouverte par erreur", () => {
  const w = world();
  w.send(w.prof, [w.ev("open", min(0)), w.ev("cancel", min(1))], min(2));
  assert.equal(w.state().sessions.length, 0);
  assert.equal(w.send(w.prof, [w.ev("open", min(3)), w.mark(w.a, min(4)), w.ev("cancel", min(5))], min(6)).refused.length, 1);
});

test("retirer un étudiant enregistré par erreur, puis clôturer", () => {
  const w = world();
  w.send(w.cp, [w.ev("open", min(0)), w.mark(w.a, min(1)), w.mark(w.a, min(2), { present: false, method: "manuel" }), w.ev("close", min(3))], min(4));
  assert.equal(w.state().of(w.a), false);
});

test("le téléphone montre la même chose que le serveur, avant et après l'envoi", () => {
  const w = world();
  const empty = snap(w.send(w.prof, [], min(0)));
  const events = [w.ev("open", min(0)), w.mark(w.a, min(1)), w.mark(w.b, min(2)), w.ev("close", min(5))];
  const names = (v: ReturnType<typeof viewSession>) => [v!.present.map((p) => p.name), v!.missing.map((p) => p.name), !!v!.closedAt];
  const local = viewSession(empty, events, w.course, DAY, min(6));
  const remote = viewSession(snap(w.send(w.prof, events, min(6))), [], w.course, DAY, min(6));
  assert.deepEqual(names(local), [["A", "B"], ["C"], true]);
  assert.deepEqual(names(remote), names(local));
  assert.equal(local!.waiting && !remote!.waiting, true);
});

test("un nouvel étudiant n'apparaît pas dans une ancienne séance, un ancien y reste", () => {
  const w = world();
  w.send(w.prof, [w.ev("open", min(0)), w.mark(w.a, min(1)), w.ev("close", min(5))], min(5));
  db().insert(students).values({ name: "D", searchName: "d", matricule: "D", promotionId: w.l1, qrToken: "TD" }).run();
  db().update(students).set({ promotionId: w.l2 }).where(eq(students.id, w.a)).run();
  const v = viewSession(snap(w.send(w.prof, [], min(9))), [], w.course, DAY, min(9))!;
  assert.deepEqual([v.present.map((p) => p.name), v.missing.map((p) => p.name)], [["A"], ["B", "C"]]);
});

test("reconnaître un QR Code sans le stocker", () => {
  const w = world();
  const r = w.send(w.prof, [w.ev("open", min(0)), w.mark(w.a, min(1))], min(2));
  assert.ok(!JSON.stringify(r).includes('"TA"'));
  const v = viewSession(snap(r), [], w.course, DAY, min(2))!;
  assert.deepEqual([qrDigest("TA"), qrDigest("TB"), qrDigest("TX")].map((q) => findScan(snap(r), v, q).kind), ["already", "ok", "unknown"]);
});

test("rien n'est renvoyé si rien n'a changé", () => {
  const w = world();
  const r = w.send(w.prof, [w.ev("open", min(0)), w.mark(w.a, min(1))], min(2));
  const v = (o: Record<string, object>) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, (x as { v: string }).v]));
  const again = sync(w.prof, { user: w.prof.id, now: min(3), events: [], have: { students: v(r.students), sessions: v(r.sessions) } }, min(3));
  assert.deepEqual([...Object.values(again.students), ...Object.values(again.sessions)], [{ same: true }, { same: true }]);
  assert.equal(allSessions(snap(r), [], min(3)).length, 1);
});
