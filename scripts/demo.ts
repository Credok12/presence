/** Remplit une base vide avec des données d'exemple : npm run demo */
import { count, eq } from "drizzle-orm";
import { db } from "../src/db";
import { attendances, attendanceSessions, courses, promotions, students, users } from "../src/db/schema";
import { hashPassword, newQrToken } from "../src/lib/crypto";
import { academicYear, plain } from "../src/lib/text";
import { endOfDay, monday, shiftDay, todayIs } from "../src/lib/time";

const FIRST = "Jean Sarah Benjamin Christelle Daniel Fiston Gloire Ruben Naomie Patient Déborah Josué Rachel Héritier Grâce Élie Divine Trésor Prisca Junior Espérance Moïse Nadège Cédric Ornella Yannick Blandine Serge".split(" ");
const LAST = "Mukendi Mbuyi Ilunga Mbayo Kasongo Mutombo Banza Kabuya Ngoy Lukusa Tshimanga Kalala Mwamba Nsimba Mulumba Kazadi Ndaya Kapinga Mpoyo".split(" ");
const PASSWORD = "presence-demo";
const WEEKS = 6;

/** Hasard toujours identique, pour que l'exemple soit le même partout. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

async function main() {
  const d = db();
  if (d.select({ n: count() }).from(promotions).get()!.n > 0) {
    console.log("La base contient déjà des données : rien n'a été changé.");
    return;
  }
  const passwordHash = await hashPassword(PASSWORD);
  d.transaction((tx) => {
    const user = (name: string, login: string, role: "admin" | "prof" | "cp", promotionId?: string) =>
      tx.insert(users).values({ name, login, role, promotionId, passwordHash, mustChangePassword: false }).returning().get().id;
    if (tx.select({ n: count() }).from(users).get()!.n === 0) user("Admin Démo", "0810000001", "admin");
    const kabongo = user("Pierre Kabongo", "0810000002", "prof");
    const nzuzi = user("Marie Nzuzi", "0810000003", "prof");
    const tshibangu = user("Alain Tshibangu", "0810000004", "prof");
    let k = 0;
    const promo = (name: string, size: number, list: [string, string | null][]) => {
      const p = tx.insert(promotions).values({ name, faculty: "Faculté des sciences informatiques", year: academicYear() }).returning().get();
      for (const [course, profId] of list) tx.insert(courses).values({ name: course, profId, promotionId: p.id }).run();
      for (let i = 0; i < size; i++, k++) {
        const n = `${FIRST[k % FIRST.length]} ${LAST[(k * 7 + Math.floor(k / 28)) % LAST.length]}`;
        tx.insert(students).values({ name: n, searchName: plain(n), matricule: `INF${String(k + 1).padStart(3, "0")}`, promotionId: p.id, qrToken: newQrToken() }).run();
      }
      return p.id;
    };
    const l1 = promo("L1 Informatique", 118, [["Algorithmique", nzuzi], ["Structures de données", kabongo]]);
    const l2 = promo("L2 Informatique", 48, [["Génie logiciel", kabongo], ["Programmation orientée objet", kabongo], ["Bases de données", nzuzi], ["Anglais technique", null]]);
    promo("L3 Informatique", 52, [["Réseaux", tshibangu]]);
    const cps = new Map([[l1, user("Josué Ilunga", "0810000005", "cp", l1)], [l2, user("Grâce Mwamba", "0810000006", "cp", l2)]]);

    // Les séances des semaines passées, une par cours et par semaine.
    const random = seeded(7);
    const today = todayIs();
    const habit = new Map(tx.select().from(students).all().map((s) => [s.id, random() < 0.06 ? 0.45 : 0.82 + random() * 0.18]));
    tx.select().from(courses).all().forEach((c, i) => {
      const roster = tx.select({ id: students.id }).from(students).where(eq(students.promotionId, c.promotionId)).all();
      const cp = cps.get(c.promotionId);
      for (let w = WEEKS; w >= 0; w--) {
        const day = shiftDay(monday(today), -7 * w + (i % 6));
        if (day >= today) continue;
        const openedAt = endOfDay(day) + 1000 - 86_400_000 + (8 + (i % 3) * 2.5) * 3_600_000 + Math.floor(random() * 9) * 60_000;
        const by = cp && (!c.profId || random() < 0.35) ? cp : c.profId;
        const closedAt = openedAt + 24 * 60_000;
        const s = tx.insert(attendanceSessions).values({ courseId: c.id, day, openedAt, openedBy: by, closedAt, closedBy: by }).returning().get();
        for (const { id } of roster) {
          const present = random() < habit.get(id)!;
          const at = present ? openedAt + Math.floor(random() * 20 * 60_000) : closedAt;
          tx.insert(attendances).values({ sessionId: s.id, studentId: id, present, at, method: !present ? "cloture" : random() < 0.08 ? "manuel" : "qr", userId: by, receivedAt: at }).run();
        }
      }
    });
  });
  console.log(`Données d'exemple ajoutées. Mot de passe de tous les comptes : ${PASSWORD}
  Admin  0810000001 (seulement si aucun compte n'existait)
  Prof   0810000002
  CP     0810000006`);
}
main();
