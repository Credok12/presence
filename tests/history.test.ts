import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { and, eq } from "drizzle-orm";
import ExcelJS from "exceljs";

const file = path.join(tmpdir(), `presence-history-${process.pid}.db`);
process.env.PRESENCE_DB = file;
after(() => ["", "-wal", "-shm"].forEach((x) => rmSync(file + x, { force: true })));

import { db } from "../src/db";
import { attendances, attendanceSessions as sessions, courses, promotions, students, users } from "../src/db/schema";
import { sync } from "../src/lib/attendance/server";
import type { Snapshot, SyncRequest } from "../src/lib/attendance/types";
import { historyOf, viewSession } from "../src/lib/attendance/view";
import { courseXlsx, fileName, sessionXlsx } from "../src/lib/excel";
import { courseBook, courseRates, dayRates, mostAbsent, sessionBook, studentHistory } from "../src/lib/history";
import { percent } from "../src/lib/text";
import { dayOf, monday } from "../src/lib/time";

const T0 = Date.parse("2027-01-11T06:00:00Z");
const DAY = 86_400_000;
const days = ["2026-12-14", "2027-01-04", "2027-01-11"];

/** Un cours avec trois séances : A toujours là, B jamais, C arrivé après la première, D parti ensuite. */
function world() {
  const d = db();
  for (const t of [attendances, sessions, students, courses, users, promotions]) d.delete(t).run();
  const promo = (name: string) => d.insert(promotions).values({ name, year: "2026-2027" }).returning().get().id;
  const [l1, l2] = [promo("L1"), promo("L2")];
  const user = (name: string, role: "prof" | "cp", promotionId: string | null = null) => ({ ...d.insert(users).values({ name, login: name, role, promotionId, passwordHash: "x" }).returning().get(), role });
  const prof = user("Prof", "prof"), cp = user("Chef", "cp", l1), other = user("Autre", "prof");
  const course = (name: string, promotionId: string, profId: string) => d.insert(courses).values({ name, promotionId, profId }).returning().get().id;
  const algo = course("Algo : bases/1", l1, prof.id), bd = course("Bases de données", l1, other.id);
  const student = (n: string, promotionId = l1) => d.insert(students).values({ name: n, searchName: n.toLowerCase(), matricule: `00${n}`, promotionId, qrToken: "T" + n }).returning().get().id;
  const [A, B, C, D] = ["A", "B", "C", "D"].map((n) => student(n));
  const session = (courseId: string, i: number, marks: Record<string, boolean>, open = false, by = prof.id) => {
    const at = T0 - (i === 0 ? 28 : i === 1 ? 7 : 0) * DAY;
    const s = d.insert(sessions).values({ courseId, day: days[i], openedAt: at, openedBy: by, closedAt: open ? null : at + 60_000 }).returning().get().id;
    for (const [studentId, present] of Object.entries(marks)) d.insert(attendances).values({ sessionId: s, studentId, present, at, method: present ? "qr" : "cloture", userId: by, receivedAt: at }).run();
    return s;
  };
  session(algo, 0, { [A]: true, [B]: false, [D]: true });
  session(algo, 1, { [A]: true, [B]: false, [C]: true, [D]: false }, false, cp.id);
  const last = session(algo, 2, { [A]: true, [B]: false, [C]: false });
  session(bd, 2, { [A]: false }, false, other.id);
  d.update(students).set({ promotionId: l2 }).where(eq(students.id, D)).run();
  const ask = (me: typeof prof | typeof cp, more: Partial<SyncRequest> = {}) => sync(me, { user: me.id, now: T0 + 120_000, events: [], have: { students: {}, sessions: {} }, ...more }, T0 + 120_000);
  return { l1, prof, cp, other, algo, bd, A, B, C, D, last, session, ask };
}
const load = async (data: ArrayBuffer | ExcelJS.Buffer) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as ArrayBuffer);
  return wb;
};

test("un taux ne montre 100 % que si personne ne manque", () => {
  assert.deepEqual([percent(0, 0), percent(0, 9), percent(999, 1000), percent(1, 1000), percent(44, 48), percent(3, 3)], ["–", "0\u00a0%", "99\u00a0%", "1\u00a0%", "92\u00a0%", "100\u00a0%"]);
  assert.deepEqual([monday("2027-01-11"), monday("2027-01-10"), monday("2027-01-13")], ["2027-01-11", "2027-01-04", "2027-01-11"]);
});

test("un cours : chaque étudiant, chaque séance clôturée", () => {
  const w = world();
  const b = courseBook(w.algo)!;
  assert.deepEqual(b.sessions.map((s) => s.day), days);
  assert.deepEqual(b.rows.map((r) => [r.name, r.marks, r.present, r.absent]), [
    ["A", [true, true, true], 3, 0],
    ["B", [false, false, false], 0, 3],
    ["C", [null, true, false], 1, 1],
    ["D", [true, false, null], 1, 1],
  ]);
  db().update(sessions).set({ closedAt: null }).where(eq(sessions.id, w.last)).run();
  assert.deepEqual(courseBook(w.algo)!.sessions.map((s) => s.day), days.slice(0, 2));
  assert.equal(courseBook("inconnu"), null);
});

test("fichier Excel d'un cours : dates, P et A, totaux, rien d'un autre cours", async () => {
  const w = world();
  const wb = await load(await courseXlsx(courseBook(w.algo)!));
  assert.deepEqual(wb.worksheets.map((s) => s.name), ["Présences", "Séances"]);
  const ws = wb.getWorksheet("Présences")!;
  const head = (ws.getRow(4).values as unknown[]).slice(1);
  assert.deepEqual(head.slice(0, 2), ["Nom", "Matricule"]);
  assert.deepEqual(head.slice(2, 5).map((d) => (d as Date).toISOString().slice(0, 10)), days);
  const line = (r: number) => Array.from((ws.getRow(r).values as unknown[]).slice(1), (v) => (v && typeof v === "object" && "formula" in v ? ((v as { result?: unknown }).result ?? 0) : v)); // la relecture oublie les zéros
  assert.deepEqual(line(6), ["B", "00B", "A", "A", "A", 0, 3, 0]);
  assert.deepEqual(line(7), ["C", "00C", undefined, "P", "A", 1, 1, 0.5]);
  assert.deepEqual(line(9), ["Présents", "", 2, 2, 1]);
  assert.equal((ws.getCell("G6").value as { formula: string }).formula, 'COUNTIF(C6:E6,"A")');
  const list = wb.getWorksheet("Séances")!;
  assert.equal(list.rowCount, 4);
  assert.deepEqual([list.getCell("B3").value, list.getCell("C4").value, list.getCell("E4").value, list.getCell("F4").value], ["CP Chef", "08:00", 1, 2]);
  assert.equal(fileName({ course: "Algo : bases/1", promotion: "L1" }), "Algo bases 1, L1.xlsx");
});

test("un cours sans séance donne un fichier vide mais lisible", async () => {
  const w = world();
  const id = db().insert(courses).values({ name: "Neuf", promotionId: w.l1 }).returning().get().id;
  const ws = (await load(await courseXlsx(courseBook(id)!))).getWorksheet("Présences")!;
  assert.deepEqual((ws.getRow(4).values as unknown[]).slice(1), ["Nom", "Matricule", "Présences", "Absences", "Taux"]);
  assert.equal(ws.getCell("A5").value, "A");
});

test("fichier Excel d'une séance", async () => {
  const w = world();
  db().update(attendances).set({ present: true, method: "correction" }).where(and(eq(attendances.sessionId, w.last), eq(attendances.studentId, w.C))).run();
  const ws = (await load(await sessionXlsx(sessionBook(eq(sessions.id, w.last))!))).getWorksheet("Présences")!;
  const line = (r: number) => (ws.getRow(r).values as unknown[]).slice(1);
  assert.deepEqual([line(5), line(6), line(7)], [["A", "00A", "Présent", "08:00", "QR Code"], ["B", "00B", "Absent", "", ""], ["C", "00C", "Présent", "", "Corrigé par Prof"]]);
});

test("taux par jour, par cours, étudiants souvent absents", () => {
  const w = world();
  assert.deepEqual([...dayRates("2027-01-05", "2027-01-11")], [["2027-01-11", { present: 1, total: 4 }]]);
  assert.deepEqual(courseRates().get(w.algo), { sessions: 3, present: 5, total: 10 });
  assert.deepEqual(mostAbsent(5).map((s) => [s.name, s.absences, s.total]), [["B", 3, 3]]);
  assert.deepEqual(studentHistory(w.A).map((c) => [c.course, c.present, c.total, c.absent]), [["Algo : bases/1", 3, 3, []], ["Bases de données", 0, 1, ["2027-01-11"]]]);
});

test("le téléphone reçoit tout l'historique, mais les noms seulement des derniers jours", () => {
  const w = world();
  const r = w.ask(w.prof);
  assert.ok("list" in r.history && "map" in r.rates);
  assert.deepEqual(r.history.list.map((h) => [h.day, h.by, h.present, h.total]), [["2027-01-11", "vous", 1, 3], ["2027-01-04", "le CP", 2, 4], ["2026-12-14", "vous", 2, 3]]);
  assert.deepEqual(r.rates.map[w.C], [1, 2]);
  assert.deepEqual(Object.keys(r.sessions).sort(), [`${w.algo}/2027-01-04`, `${w.algo}/2027-01-11`]);
  // Le CP voit tous les cours de sa promotion, le prof seulement les siens.
  const c = w.ask(w.cp);
  assert.equal("list" in c.history && c.history.list.length, 4);
  const again = w.ask(w.prof, { have: { students: {}, sessions: {}, history: r.history.v, rates: r.rates.v } });
  assert.deepEqual([again.history, again.rates], [{ same: true }, { same: true }]);
});

test("une ancienne séance s'ouvre sur demande, jamais celle d'un autre prof", () => {
  const w = world();
  w.session(w.bd, 0, { [w.A]: true }, false, w.other.id);
  const r = w.ask(w.prof, { want: [`${w.algo}/${days[0]}`, `${w.bd}/${days[0]}`, "abc"] });
  assert.equal(Object.keys(r.sessions).length, 3);
  assert.ok(`${w.algo}/${days[0]}` in r.sessions);
  const snap: Snapshot = {
    user: r.user, courses: r.courses,
    students: Object.fromEntries(Object.entries(r.students).map(([k, v]) => [k, "list" in v ? v.list : []])),
    sessions: Object.fromEntries(Object.entries(r.sessions).flatMap(([k, v]) => ("session" in v ? [[k, v.session]] : []))),
    history: "list" in r.history ? r.history.list : [], rates: {},
  };
  const old = viewSession(snap, [], w.algo, days[0], T0)!;
  assert.deepEqual([old.present.map((p) => p.name), old.missing.map((p) => p.name)], [["A", "D"], ["B"]]);
  // L'historique dit la même chose, que la séance soit détaillée sur le téléphone ou non.
  const lines = (s: Snapshot) => historyOf(s, [], T0 + 120_000).map((l) => [l.day, l.by, l.present, l.total]);
  assert.deepEqual(lines({ ...snap, sessions: {} }), lines(snap));
  // Une correction faite hors ligne se voit tout de suite dans l'historique.
  const fix = { id: "x", type: "mark" as const, courseId: w.algo, day: days[0], at: T0 + 60_000, studentId: w.B, present: true, method: "correction" as const };
  assert.deepEqual(historyOf(snap, [fix], T0 + 120_000).filter((l) => l.waiting).map((l) => [l.day, l.present]), [[days[0], 3]]);
  assert.equal(dayOf(fix.at), days[2]);
  const after = w.ask(w.prof, { events: [fix], want: [`${w.algo}/${days[0]}`] });
  assert.deepEqual([after.refused, "list" in after.history && after.history.list.at(-1)!.present], [[], 3]);
});
