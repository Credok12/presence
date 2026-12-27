import ExcelJS from "exceljs";
import { takenBy, type CourseBook, type SessionBook } from "./history";
import { plural } from "./text";
import { hourOf, longDay } from "./time";

const HEAD = 4;
const FONT = { name: "Calibri", size: 11 };
const BOLD = { ...FONT, bold: true };
const MUTED = { ...FONT, color: { argb: "FF5B6470" } };
const fill = (argb: string) => ({ type: "pattern", pattern: "solid", fgColor: { argb }, bgColor: { argb } }) as const;
/** Un jour sans heure : Excel l'affiche pareil partout. */
const date = (day: string) => new Date(`${day}T00:00:00Z`);

export const fileName = (s: { course: string; promotion: string; day?: string }) =>
  `${[s.course, s.promotion, s.day].filter(Boolean).join(", ").replace(/[\\/:*?"<>|\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim()}.xlsx`;

function start(title: string, sub: string, note: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Présence";
  const ws = wb.addWorksheet("Présences", { pageSetup: { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${HEAD}:${HEAD}` } });
  ws.getCell("A1").value = title;
  ws.getCell("A1").font = { ...BOLD, size: 16 };
  ws.getCell("A2").value = sub;
  ws.getCell("A3").value = note;
  ws.getCell("A2").font = ws.getCell("A3").font = MUTED;
  return { wb, ws };
}
function header(ws: ExcelJS.Worksheet, row: number, values: (string | Date)[]) {
  const r = ws.getRow(row);
  r.values = values;
  r.height = 22;
  r.eachCell((c) => {
    c.font = BOLD;
    c.fill = fill("FFF3F4F4");
    c.border = { bottom: { style: "thin", color: { argb: "FFC9CFCC" } } };
    c.alignment = { vertical: "middle", horizontal: Number(c.col) > 2 ? "center" : "left" };
  });
  return r;
}

/** Un fichier par cours, jamais mélangé avec un autre. */
export async function courseXlsx(b: CourseBook) {
  const { wb, ws } = start(b.name, [b.promotion, b.year, b.prof].filter(Boolean).join(", "), "P : présent, A : absent, vide : pas encore dans la promotion");
  const n = b.sessions.length;
  const last = ws.getColumn(2 + n).letter;
  const [P, A, R] = [3, 4, 5].map((k) => ws.getColumn(k + n).letter);
  header(ws, HEAD, ["Nom", "Matricule", ...b.sessions.map((s) => date(s.day)), "Présences", "Absences", "Taux"]);
  b.rows.forEach((s, i) => {
    const r = HEAD + 1 + i;
    const row = ws.getRow(r);
    const marked = s.present + s.absent;
    // Des formules : si une case est changée dans Excel, les totaux suivent.
    const total = (x: string, result: number) => (n ? { formula: `COUNTIF(C${r}:${last}${r},"${x}")`, result } : 0);
    row.values = [
      s.name,
      s.matricule,
      ...s.marks.map((m) => (m === null ? null : m ? "P" : "A")),
      total("P", s.present),
      total("A", s.absent),
      { formula: `IF(${P}${r}+${A}${r}=0,"",${P}${r}/(${P}${r}+${A}${r}))`, result: marked ? s.present / marked : "" },
    ];
    row.getCell(2).numFmt = "@";
    for (let c = 3; c <= n + 5; c++) row.getCell(c).alignment = { horizontal: "center" };
  });
  const end = HEAD + b.rows.length;
  if (n && b.rows.length) {
    const total = ws.getRow(end + 1);
    total.values = ["Présents", "", ...b.sessions.map((s, i) => ({ formula: `COUNTIF(${ws.getColumn(3 + i).letter}${HEAD + 1}:${ws.getColumn(3 + i).letter}${end},"P")`, result: s.present }))];
    total.eachCell((c) => {
      c.font = BOLD;
      c.border = { top: { style: "thin", color: { argb: "FFC9CFCC" } } };
      if (Number(c.col) > 2) c.alignment = { horizontal: "center" };
    });
    const rule = (value: string, ink: string, back: string, priority: number) => ({ type: "cellIs", operator: "equal", formulae: [`"${value}"`], priority, style: { font: { color: { argb: ink } }, fill: fill(back) } }) as ExcelJS.CellIsRuleType;
    ws.addConditionalFormatting({ ref: `C${HEAD + 1}:${last}${end}`, rules: [rule("A", "FFB42318", "FFFEECEB", 1), rule("P", "FF08704A", "FFE7F6EF", 2)] });
    ws.autoFilter = `A${HEAD}:${R}${end}`;
  }
  ws.getColumn(1).width = 30;
  ws.getColumn(2).width = 16;
  for (let c = 3; c <= n + 2; c++) {
    ws.getColumn(c).width = 8;
    ws.getCell(HEAD, c).numFmt = "dd/mm";
  }
  for (const c of [P, A, R]) ws.getColumn(c).width = 13;
  for (let r = HEAD + 1; r <= end; r++) ws.getCell(`${R}${r}`).numFmt = "0%";
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: HEAD }];
  ws.pageSetup.orientation = "landscape";

  const list = wb.addWorksheet("Séances", { pageSetup: { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  header(list, 1, ["Date", "Prise par", "Ouverte à", "Fermée à", "Présents", "Absents", "Taux"]);
  b.sessions.forEach((s, i) => {
    const row = list.getRow(i + 2);
    row.values = [date(s.day), takenBy(s), hourOf(s.openedAt), s.auto ? "minuit" : hourOf(s.closedAt!), s.present, s.total - s.present, s.total ? s.present / s.total : ""];
    row.getCell(1).numFmt = "dd/mm/yyyy";
    row.getCell(1).alignment = { horizontal: "left" };
    row.getCell(7).numFmt = "0%";
    for (let c = 3; c <= 7; c++) row.getCell(c).alignment = { horizontal: "center" };
  });
  [14, 30, 12, 12, 12, 12, 10].forEach((w, i) => (list.getColumn(i + 1).width = w));
  list.views = [{ state: "frozen", ySplit: 1 }];
  return wb.xlsx.writeBuffer();
}

export const how = (r: { method: string; by: string | null }) =>
  r.method === "qr" ? "QR Code" : r.method === "manuel" ? "À la main" : r.method === "correction" ? `Corrigé par ${r.by ?? "le prof"}` : "";

export async function sessionXlsx(b: SessionBook) {
  const absent = b.total - b.present;
  const { wb, ws } = start(b.course, `${b.promotion}, ${longDay(b.day)} ${b.day.slice(0, 4)}, prise par ${takenBy(b)}`, `${plural(b.present, "présent")}, ${plural(absent, "absent")}`);
  header(ws, HEAD, ["Nom", "Matricule", "Présence", "Heure", "Enregistré"]);
  b.rows.forEach((s, i) => {
    const row = ws.getRow(HEAD + 1 + i);
    row.values = [s.name, s.matricule, s.present ? "Présent" : "Absent", s.present && s.method !== "correction" ? hourOf(s.at) : "", how(s)];
    row.getCell(2).numFmt = "@";
    if (!s.present) row.getCell(3).font = { ...BOLD, color: { argb: "FFB42318" } };
    for (let c = 3; c <= 5; c++) row.getCell(c).alignment = { horizontal: "center" };
  });
  [30, 16, 13, 10, 32].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  if (b.rows.length) ws.autoFilter = `A${HEAD}:E${HEAD + b.rows.length}`;
  ws.views = [{ state: "frozen", ySplit: HEAD }];
  return wb.xlsx.writeBuffer();
}
