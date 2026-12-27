import { createHash } from "node:crypto";
import { and, asc, eq, gte, inArray, isNull, lt, or } from "drizzle-orm";
import { db, type Tx } from "../../db";
import { attendances, attendanceSessions, auditLogs, courses, promotions, studentPhotos, students, users } from "../../db/schema";
import { QR_PREFIX } from "../crypto";
import { sessionRows, studentRates, takenBy } from "../history";
import { plural } from "../text";
import { dayOf, endOfDay, hourOf, shiftDay } from "../time";
import { sessionKey, type Event, type Past, type Session, type Student, type SyncRequest, type SyncResponse } from "./types";

type Me = { id: string; name: string; role: "prof" | "cp"; promotionId: string | null };
type Row = typeof attendanceSessions.$inferSelect;

/** Séances gardées en entier sur le téléphone. Les plus anciennes s'ouvrent avec Internet. */
const DAYS_KEPT = 7;
const MAX_AGE = 30 * 86_400_000;
const CLOCK_TOLERANCE = 2 * 60_000;

const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("base64url").slice(0, 16);
export const qrDigest = (token: string) => createHash("sha256").update(QR_PREFIX + token).digest("base64url");

export function coursesOf(me: Me) {
  if (me.role === "cp" && !me.promotionId) return [];
  return db()
    .select({ id: courses.id, name: courses.name, promotionId: courses.promotionId, promotion: promotions.name })
    .from(courses)
    .innerJoin(promotions, eq(promotions.id, courses.promotionId))
    .where(me.role === "cp" ? eq(courses.promotionId, me.promotionId!) : eq(courses.profId, me.id))
    .orderBy(asc(promotions.name), asc(courses.name))
    .all();
}

/** À la clôture, tous les étudiants actifs qui n'ont pas été enregistrés deviennent absents. */
function close(tx: Tx, s: Row, at: number, userId: string | null) {
  tx.update(attendanceSessions).set({ closedAt: at, closedBy: userId, closedAuto: !userId }).where(eq(attendanceSessions.id, s.id)).run();
  const roster = tx
    .select({ id: students.id })
    .from(students)
    .innerJoin(courses, eq(courses.promotionId, students.promotionId))
    .where(and(eq(courses.id, s.courseId), eq(students.active, true)))
    .all();
  const receivedAt = Date.now();
  for (const { id } of roster)
    tx.insert(attendances).values({ sessionId: s.id, studentId: id, present: false, at, method: "cloture", userId, receivedAt }).onConflictDoNothing().run();
}

const hasPresent = (tx: Tx, id: string) =>
  !!tx.select({ s: attendances.studentId }).from(attendances).where(and(eq(attendances.sessionId, id), eq(attendances.present, true))).limit(1).get();

/** Ferme à minuit les séances oubliées. Une séance où personne n'a été enregistré est retirée. */
export function closeForgotten(now = Date.now()) {
  const old = db().select().from(attendanceSessions).where(and(isNull(attendanceSessions.closedAt), lt(attendanceSessions.day, dayOf(now)))).all();
  if (!old.length) return;
  db().transaction((tx) => {
    for (const s of old) {
      if (hasPresent(tx, s.id)) close(tx, s, endOfDay(s.day), null);
      else tx.delete(attendanceSessions).where(eq(attendanceSessions.id, s.id)).run();
    }
  });
}

function applyEvents(me: Me, events: Event[], skew: number, now: number) {
  const refused: { id: string; reason: string }[] = [];
  const mine = new Map(coursesOf(me).map((c) => [c.id, c]));
  const log = (tx: Tx, action: string, detail: string) => tx.insert(auditLogs).values({ userId: me.id, action, detail }).run();

  db().transaction((tx) => {
    const find = (courseId: string, day: string) =>
      tx.select().from(attendanceSessions).where(and(eq(attendanceSessions.courseId, courseId), eq(attendanceSessions.day, day))).get();
    const ensure = (courseId: string, day: string, at: number, name: string) => {
      const known = find(courseId, day);
      if (known) return known;
      log(tx, "séance ouverte", `${name}, ${day}`);
      return tx.insert(attendanceSessions).values({ courseId, day, openedAt: at, openedBy: me.id }).returning().get();
    };

    for (const e of events) {
      const refuse = (reason: string) => refused.push({ id: e.id, reason });
      const course = mine.get(e.courseId);
      if (!course) {
        refuse("Ce cours ne vous est plus attribué.");
        continue;
      }
      const at = e.at + skew;
      if (at > now + CLOCK_TOLERANCE || at < now - MAX_AGE) {
        refuse(`${course.name} : l’heure de ce téléphone est fausse.`);
        continue;
      }
      const correction = e.type === "mark" && e.method === "correction";
      // Avec une horloge corrigée, le jour peut changer. Une correction garde le jour de sa séance.
      const day = correction || !skew ? e.day : dayOf(at);
      if (!correction && dayOf(at) !== day) {
        refuse(`${course.name} : la séance du ${day} était terminée.`);
        continue;
      }

      if (e.type === "open") {
        ensure(course.id, day, at, course.name);
      } else if (e.type === "cancel") {
        const s = find(course.id, day);
        if (!s) continue;
        if (s.closedAt || hasPresent(tx, s.id)) refuse(`${course.name} : la séance contient déjà des présences.`);
        else {
          tx.delete(attendanceSessions).where(eq(attendanceSessions.id, s.id)).run();
          log(tx, "séance annulée", `${course.name}, ${day}`);
        }
      } else if (e.type === "close") {
        const s = ensure(course.id, day, at, course.name);
        if (s.closedAt) {
          // Clôturée hors ligne avant minuit, reçue après la fermeture automatique : la vraie heure compte.
          if (s.closedAuto) tx.update(attendanceSessions).set({ closedAt: at, closedBy: me.id, closedAuto: false }).where(eq(attendanceSessions.id, s.id)).run();
          continue;
        }
        close(tx, s, at, me.id);
        log(tx, "séance clôturée", `${course.name}, ${day}`);
      } else {
        const student = tx.select().from(students).where(eq(students.id, e.studentId ?? "")).get();
        const s = correction ? find(course.id, day) : ensure(course.id, day, at, course.name);
        if (!s || !student) {
          refuse(`${course.name} : cette séance ou cet étudiant n’existe plus.`);
          continue;
        }
        const row = tx.select().from(attendances).where(and(eq(attendances.sessionId, s.id), eq(attendances.studentId, student.id))).get();
        if (!row && student.promotionId !== course.promotionId) {
          refuse(`${student.name} n’est pas dans ${course.promotion}.`);
          continue;
        }
        if (correction && me.role !== "prof") {
          refuse("Seul le prof peut corriger une présence.");
          continue;
        }
        // Un scan fait avant la clôture est accepté même s'il arrive après. Le prof garde toujours la main.
        if (s.closedAt && at > s.closedAt && me.role !== "prof") {
          refuse(`${student.name} : la séance de ${course.name} était déjà clôturée à ${hourOf(s.closedAt)}. Le prof peut corriger.`);
          continue;
        }
        // La décision la plus récente gagne ; l'absence posée par la clôture cède toujours.
        if (row && row.method !== "cloture" && row.at >= at) continue;
        const values = { present: !!e.present, at, method: e.method ?? "manuel", userId: me.id, receivedAt: now } as const;
        tx.insert(attendances)
          .values({ sessionId: s.id, studentId: student.id, ...values })
          .onConflictDoUpdate({ target: [attendances.sessionId, attendances.studentId], set: values })
          .run();
        if (correction || (row && row.present !== values.present && row.method !== "cloture"))
          log(tx, "présence corrigée", `${student.name} : ${values.present ? "présent" : "absent"}, ${course.name}, ${day}`);
      }
    }
    if (skew) log(tx, "heure du téléphone corrigée", `Écart de ${plural(Math.round(Math.abs(skew) / 60_000), "minute")}`);
  });
  return refused;
}

export function sync(me: Me, req: SyncRequest, now = Date.now()): SyncResponse {
  const gap = now - req.now;
  const skew = Math.abs(gap) > CLOCK_TOLERANCE ? gap : 0;
  closeForgotten(now);
  const refused = req.events.length ? applyEvents(me, req.events, skew, now) : [];
  // Des séances d'hier peuvent arriver seulement maintenant.
  if (req.events.length) closeForgotten(now);

  const list = coursesOf(me);
  const promos = [...new Set(list.map((c) => c.promotionId))];
  const outStudents: SyncResponse["students"] = {};
  const inPromo = new Map<string, string>();
  for (const p of promos) {
    const rows: Student[] = db()
      .select({ id: students.id, name: students.name, matricule: students.matricule, token: students.qrToken, photo: studentPhotos.version })
      .from(students)
      .leftJoin(studentPhotos, eq(studentPhotos.studentId, students.id))
      .where(and(eq(students.promotionId, p), eq(students.active, true)))
      .orderBy(asc(students.searchName), asc(students.matricule))
      .all()
      .map(({ token, photo, ...s }) => ({ ...s, qr: qrDigest(token), photo: photo ?? 0 }));
    for (const s of rows) inPromo.set(s.id, p);
    const v = digest(rows);
    outStudents[p] = req.have.students[p] === v ? { same: true } : { v, list: rows };
  }

  const outSessions: SyncResponse["sessions"] = {};
  const mine = list.map((c) => c.id);
  if (list.length) {
    const wanted = (req.want ?? []).map((k) => k.split("/")).map(([c, d]) => and(eq(attendanceSessions.courseId, c), eq(attendanceSessions.day, d ?? "")));
    const found = db()
      .select({ s: attendanceSessions, by: users.name })
      .from(attendanceSessions)
      .leftJoin(users, eq(users.id, attendanceSessions.openedBy))
      .where(and(inArray(attendanceSessions.courseId, mine), or(gte(attendanceSessions.day, shiftDay(dayOf(now), -DAYS_KEPT)), ...wanted)))
      .all();
    for (const { s, by } of found) {
      const promo = list.find((c) => c.id === s.courseId)!.promotionId;
      const rows = db()
        .select({ id: attendances.studentId, present: attendances.present, at: attendances.at, method: attendances.method, name: students.name, matricule: students.matricule })
        .from(attendances)
        .innerJoin(students, eq(students.id, attendances.studentId))
        .where(eq(attendances.sessionId, s.id))
        .orderBy(asc(students.searchName))
        .all();
      const session: Session = {
        courseId: s.courseId,
        day: s.day,
        openedAt: s.openedAt,
        openedBy: by ?? "Compte supprimé",
        closedAt: s.closedAt,
        auto: s.closedAuto,
        rows: rows.map((r) => [r.id, r.present ? 1 : 0, r.at, r.method]),
        others: rows.filter((r) => inPromo.get(r.id) !== promo).map(({ id, name, matricule }) => ({ id, name, matricule })),
      };
      const key = sessionKey(s.courseId, s.day);
      const v = digest(session);
      outSessions[key] = req.have.sessions[key] === v ? { same: true } : { v, session };
    }
  }
  const past: Past[] = mine.length
    ? sessionRows(inArray(attendanceSessions.courseId, mine)).map((s) => ({ courseId: s.courseId, day: s.day, openedAt: s.openedAt, closedAt: s.closedAt, auto: s.auto, by: takenBy(s, me.id), present: s.present, total: s.total }))
    : [];
  const rates = studentRates(mine);
  const [hv, rv] = [digest(past), digest(rates)];
  return {
    now,
    user: { id: me.id, name: me.name, role: me.role },
    courses: list,
    students: outStudents,
    sessions: outSessions,
    history: req.have.history === hv ? { same: true } : { v: hv, list: past },
    rates: req.have.rates === rv ? { same: true } : { v: rv, map: rates },
    refused,
  };
}
