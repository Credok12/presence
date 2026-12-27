/** « Élie  KABONGO » devient « elie kabongo ». */
export function plain(s: string) {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function clean(s: unknown) {
  return typeof s === "string" ? s.normalize("NFC").replace(/\s+/g, " ").trim() : "";
}

export function cleanMatricule(s: unknown) {
  return clean(s).replace(/\s/g, "").toUpperCase();
}

/** Téléphone ou e-mail. +243 812 345 678 et 0812345678 donnent le même compte. */
export function normalizeLogin(raw: unknown): string | null {
  const s = clean(raw).toLowerCase();
  if (s.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 120 ? s : null;
  if (!/^\+?[\d\s().-]+$/.test(s)) return null;
  const digits = s.replace(/\D/g, "").replace(/^00/, "");
  const local = digits.length === 12 && digits.startsWith("243") ? "0" + digits.slice(3) : digits;
  return local.length >= 9 && local.length <= 15 ? local : null;
}

export function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((p) => p[0] ?? "").join("").toUpperCase();
}

/** L'année académique change en octobre. */
export function academicYear(d = new Date()) {
  const y = d.getMonth() >= 9 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${y + 1}`;
}

/** 92 %. Une seule absence suffit pour ne plus afficher 100 %. */
export function rate(present: number, total: number) {
  if (!total) return 0;
  const r = Math.round((100 * present) / total);
  return present && present < total ? Math.min(99, Math.max(1, r)) : r;
}
export const percent = (present: number, total: number) => (total ? `${rate(present, total)}\u00a0%` : "–");
/** En dessous, le taux est signalé. */
export const LOW = 80;

export function plural(n: number, one: string, many = one + "s") {
  return `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
}
