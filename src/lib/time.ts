/** Heure de l'université, UTC+2 (le signe est inversé dans ce nom) : elle fixe le jour d'une séance et la fermeture à minuit. */
export const TIME_ZONE = "Etc/GMT-2";

const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

function split(ms: number) {
  return Object.fromEntries(parts.formatToParts(ms).map((p) => [p.type, p.value]));
}

/** Jour local, sous la forme AAAA-MM-JJ. */
export function dayOf(ms: number) {
  const p = split(ms);
  return `${p.year}-${p.month}-${p.day}`;
}

export const todayIs = () => dayOf(Date.now());

/** 08:05 */
export function hourOf(ms: number) {
  const p = split(ms);
  return `${p.hour}:${p.minute}`;
}

/** Dernière seconde du jour. */
export function endOfDay(day: string) {
  const midnightUtc = Date.parse(`${day}T00:00:00Z`) + 86_400_000;
  const p = split(midnightUtc);
  const offset = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`) - midnightUtc;
  return midnightUtc - offset - 1000;
}

export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export function shiftDay(day: string, n: number) {
  return new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** « lundi 11 janvier » */
export function longDay(day: string) {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(Date.parse(`${day}T12:00:00Z`));
}
/** « 11 janvier » */
export const dayMonth = (day: string) => longDay(day).split(" ").slice(1).join(" ");
/** 11/01 */
export const shortDay = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`;
/** Lundi de la même semaine. */
export const monday = (day: string) => shiftDay(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
export function shortWeekday(day: string) {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "UTC" }).format(Date.parse(`${day}T12:00:00Z`));
}
