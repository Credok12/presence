import assert from "node:assert/strict";
import { test } from "node:test";
import ExcelJS from "exceljs";
import { hashPassword, newQrToken, verifyPassword } from "../src/lib/crypto";
import { ImportError, parseCsv, parseStudents, templateXlsx } from "../src/lib/import";
import { qrPath } from "../src/lib/qr";
import { academicYear, cleanMatricule, normalizeLogin, plain } from "../src/lib/text";

const buf = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

test("un même téléphone donne toujours le même identifiant", () => {
  for (const s of ["0812345678", "+243 812 345 678", "00243812345678", "081-234-56.78"]) assert.equal(normalizeLogin(s), "0812345678");
  assert.equal(normalizeLogin(" Prof@Univ.CD "), "prof@univ.cd");
  for (const s of ["", "abc", "12", "a@b", null]) assert.equal(normalizeLogin(s), null);
});

test("recherche sans accents, matricule propre, année académique", () => {
  assert.equal(plain("  Élie   KABONGO "), "elie kabongo");
  assert.equal(cleanMatricule(" inf 001 "), "INF001");
  assert.equal(academicYear(new Date(2026, 8, 30)), "2025-2026");
  assert.equal(academicYear(new Date(2026, 9, 1)), "2026-2027");
});

test("mots de passe", async () => {
  const h = await hashPassword("secret-123");
  assert.ok(!h.includes("secret"));
  assert.equal(await verifyPassword("secret-123", h), true);
  assert.equal(await verifyPassword("secret-124", h), false);
  assert.equal(await verifyPassword("x", "abîmé"), false);
});

test("les QR Codes sont uniques et dessinés", () => {
  const all = new Set(Array.from({ length: 5000 }, newQrToken));
  assert.equal(all.size, 5000);
  const { size, d } = qrPath(newQrToken());
  assert.ok(size >= 21 && d.startsWith("M"));
});

test("CSV français : point-virgule, guillemets, ancien codage Windows, zéros gardés", async () => {
  assert.deepEqual(parseCsv(new TextEncoder().encode('a;"b;""c"""\r\n1;2')), [["a", 'b;"c"'], ["1", "2"]]);
  const latin = Uint8Array.from("Matricule;Nom\n001;H\u00e9l\u00e8ne Mbuyi\n", (c) => c.charCodeAt(0));
  const rows = await parseStudents("l.csv", latin.buffer as ArrayBuffer, "L1");
  assert.deepEqual(rows.map((r) => [r.matricule, r.name, r.problem]), [["001", "Hélène Mbuyi", ""]]);
});

test("l'import signale les problèmes ligne par ligne", async () => {
  const csv = "Liste des étudiants\n\nN° Matricule,Nom,Post-nom,Prénom,Promotion\nINF001,Mukendi,Kalala,Jean,L1 Informatique\ninf001,Autre,,Paul,\n,Sans,,Code,\nINF003,,,,\n,,,,\nINF004,Mbuyi,,Sarah,L2 Informatique\n";
  const rows = await parseStudents("l.csv", buf(csv), "L1 informatique");
  assert.deepEqual(rows.map((r) => [r.line, r.name, r.problem]), [
    [4, "Mukendi Kalala Jean", ""],
    [5, "Autre Paul", "Même matricule que ligne 4"],
    [6, "Sans Code", "Matricule manquant"],
    [7, "", "Nom manquant"],
    [9, "Mbuyi Sarah", "Autre promotion : L2 Informatique"],
  ]);
});

test("le modèle Excel rempli se relit, même avec des matricules en chiffres", async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await templateXlsx()) as ArrayBuffer);
  wb.worksheets[0].addRow(["00012", "Mukendi", "Kalala", "Jean"]);
  wb.worksheets[0].addRow([20230045, "Mbuyi", "", "Sarah"]);
  const rows = await parseStudents("m.xlsx", (await wb.xlsx.writeBuffer()) as ArrayBuffer, "L1");
  assert.deepEqual(rows.map((r) => [r.matricule, r.name, r.problem]), [["00012", "Mukendi Kalala Jean", ""], ["20230045", "Mbuyi Sarah", ""]]);
});

test("les mauvais fichiers donnent un message clair", async () => {
  await assert.rejects(parseStudents("x.xls", buf("a"), "L1"), ImportError);
  await assert.rejects(parseStudents("x.pdf", buf("a"), "L1"), ImportError);
  await assert.rejects(parseStudents("x.xlsx", buf("pas un excel"), "L1"), ImportError);
  await assert.rejects(parseStudents("x.csv", buf("a;b\n1;2"), "L1"), ImportError);
  await assert.rejects(parseStudents("x.csv", buf("Matricule;Nom\n"), "L1"), ImportError);
});
