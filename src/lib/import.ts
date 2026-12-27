import ExcelJS from "exceljs";
import { clean, cleanMatricule, plain } from "./text";

export const MAX_ROWS = 3000;

export type ImportRow = {
  line: number;
  name: string;
  matricule: string;
  /** Vide si la ligne peut être enregistrée. */
  problem: string;
};

export class ImportError extends Error {}

/** Un CSV exporté d'Excel en français utilise « ; » et parfois l'ancien codage Windows. */
export function parseCsv(buf: Uint8Array): string[][] {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    text = new TextDecoder("windows-1252").decode(buf);
  }
  text = text.replace(/^\uFEFF/, "");
  // Le fichier peut commencer par un titre : on regarde les premières lignes, pas seulement la première.
  const top = text.split(/\r?\n/, 15);
  const widest = (sep: string) => Math.max(...top.map((l) => l.split(sep).length));
  const sep = [";", "\t", ","].sort((a, b) => widest(b) - widest(a))[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

async function parseXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf);
  } catch {
    throw new ImportError("Ce fichier Excel est illisible. Enregistrez-le à nouveau en .xlsx.");
  }
  const sheet = wb.worksheets.find((s) => s.actualRowCount > 0);
  if (!sheet) throw new ImportError("Ce fichier est vide.");
  if (sheet.actualRowCount > MAX_ROWS + 20)
    throw new ImportError(`Ce fichier dépasse ${MAX_ROWS} lignes. Séparez-le en plusieurs.`);
  const rows: string[][] = [];
  sheet.eachRow((r, n) => {
    const cells: string[] = [];
    r.eachCell((c, col) => {
      cells[col - 1] = c.text ?? "";
    });
    rows[n - 1] = Array.from(cells, (v) => v ?? "");
  });
  return Array.from(rows, (r) => r ?? []);
}

const COLUMNS: Record<string, string[]> = {
  matricule: ["matricule", "n matricule", "no matricule", "numero matricule", "numero", "code"],
  full: ["nom complet", "noms", "nom et postnom", "nom et prenom", "noms et prenoms", "etudiant"],
  nom: ["nom"],
  postnom: ["postnom", "post-nom", "post nom"],
  prenom: ["prenom", "prenoms"],
  promotion: ["promotion", "classe"],
};

type Cols = Partial<Record<keyof typeof COLUMNS, number>>;
function findColumns(row: string[]): Cols | null {
  const cols: Cols = {};
  row.forEach((cell, i) => {
    const h = plain(cell).replace(/[°.:*]/g, "").trim();
    for (const [key, names] of Object.entries(COLUMNS))
      if (cols[key] === undefined && names.includes(h)) cols[key] = i;
  });
  return cols.matricule !== undefined && (cols.full ?? cols.nom) !== undefined ? cols : null;
}

export function readRows(table: string[][], promotionName: string): ImportRow[] {
  const at = table.slice(0, 15).findIndex((r) => findColumns(r));
  if (at < 0)
    throw new ImportError(
      "Je ne trouve pas les colonnes « Matricule » et « Nom ». Utilisez le modèle Excel.",
    );
  const cols = findColumns(table[at])!;
  const get = (r: string[], k: keyof typeof COLUMNS) =>
    cols[k] === undefined ? "" : clean(String(r[cols[k]!] ?? ""));
  const seen = new Map<string, number>();
  const out: ImportRow[] = [];
  table.slice(at + 1).forEach((r, i) => {
    const line = at + 2 + i;
    const name = get(r, "full") || [get(r, "nom"), get(r, "postnom"), get(r, "prenom")].filter(Boolean).join(" ");
    const matricule = cleanMatricule(get(r, "matricule"));
    if (!name && !matricule) return;
    const promo = get(r, "promotion");
    let problem = checkStudent(name, matricule);
    if (!problem && promo && plain(promo) !== plain(promotionName)) problem = `Autre promotion : ${promo}`;
    if (!problem && seen.has(matricule)) problem = `Même matricule que ligne ${seen.get(matricule)}`;
    if (!problem) seen.set(matricule, line);
    out.push({ line, name, matricule, problem });
  });
  if (!out.length) throw new ImportError("Ce fichier ne contient aucun étudiant.");
  if (out.length > MAX_ROWS)
    throw new ImportError(`Ce fichier dépasse ${MAX_ROWS} étudiants. Séparez-le en plusieurs.`);
  return out;
}

/** Message d'erreur, ou chaîne vide si tout va bien. */
export function checkStudent(name: string, matricule: string) {
  if (!matricule) return "Matricule manquant";
  if (!name) return "Nom manquant";
  if (matricule.length > 30 || !/^[\p{L}\d/_.-]+$/u.test(matricule)) return "Matricule incorrect";
  if (name.length > 120 || !/\p{L}/u.test(name)) return "Nom incorrect";
  return "";
}

export async function parseStudents(fileName: string, buf: ArrayBuffer, promotionName: string) {
  const ext = fileName.toLowerCase().split(".").pop();
  if (ext === "xls") throw new ImportError("Ancien format Excel. Enregistrez le fichier en .xlsx.");
  if (ext !== "xlsx" && ext !== "csv") throw new ImportError("Choisissez un fichier .xlsx ou .csv.");
  return readRows(ext === "csv" ? parseCsv(new Uint8Array(buf)) : await parseXlsx(buf), promotionName);
}

export async function templateXlsx() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Étudiants");
  ws.columns = [
    { header: "Matricule", key: "m", width: 18, style: { numFmt: "@" } },
    { header: "Nom", key: "n", width: 22 },
    { header: "Postnom", key: "pn", width: 22 },
    { header: "Prénom", key: "p", width: 22 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return wb.xlsx.writeBuffer();
}
