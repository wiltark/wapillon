/**
 * Date helpers shared by the pages.
 *
 * École Directe sends local times as "2026-12-01 08:15", which Safari cannot
 * parse with `new Date()`; Pronote sends ISO strings. Everything goes through
 * `parseDate` so both work everywhere.
 */

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;
/** French order, as some ED endpoints send it: "28/11/2026" or "28/11/2026 14:32". */
const FRENCH = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2})[:h](\d{2})(?::(\d{2}))?)?$/;

export function parseDate(value: string | Date | undefined | null): Date {
  if (value instanceof Date) return value;
  if (!value) return new Date(NaN);
  const text = value.trim();
  const m = LOCAL.exec(text);
  if (m) {
    const [, y, mo, d, h = "0", mi = "0", s = "0"] = m;
    return new Date(+y, +mo - 1, +d, +h, +mi, +s);
  }
  const f = FRENCH.exec(text);
  if (f) {
    const [, d, mo, y, h = "0", mi = "0", s = "0"] = f;
    return new Date(+y, +mo - 1, +d, +h, +mi, +s);
  }
  return new Date(text);
}

export const isValidDate = (d: Date) => !Number.isNaN(d.getTime());

/** "2026-12-01" in local time — never `toISOString()`, which shifts to UTC. */
export function localISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getMonday(date: Date): Date {
  const d = startOfDay(date);
  const dow = d.getDay();
  d.setDate(d.getDate() + (dow === 0 ? -6 : 1 - dow));
  return d;
}

export function isSameDay(a: Date, b: Date): boolean {
  return localISO(a) === localISO(b);
}

/** Minutes since local midnight. */
export function minutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** "08:15" */
export function formatHM(date: Date): string {
  if (!isValidDate(date)) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** "8h15" for durations or friendly times. */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

const DAY = new Intl.DateTimeFormat("fr-FR", { weekday: "long" });
const DAY_SHORT = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const DATE_LONG = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const DATE_SHORT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Formatters never throw: a date the API sent in an unexpected shape renders
 * as nothing instead of taking the whole page down.
 */
const safe = (fmt: Intl.DateTimeFormat, d: Date) => (isValidDate(d) ? fmt.format(d) : "");

/** "Mardi" */
export const dayName = (d: Date) => cap(safe(DAY, d));
/** "mar." */
export const dayShort = (d: Date) => safe(DAY_SHORT, d);
/** "Mardi 1 décembre" */
export const longDate = (d: Date) => cap(safe(DATE_LONG, d));
/** "1 déc." */
export const shortDate = (d: Date) => safe(DATE_SHORT, d);

/**
 * How a date reads next to today: "Aujourd'hui", "Demain", "Hier", a weekday
 * within the coming week, otherwise "1 déc.".
 */
export function relativeDay(date: Date, now = new Date()): string {
  if (!isValidDate(date)) return "";
  const diff = Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / 86_400_000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Demain";
  if (diff === -1) return "Hier";
  if (diff > 1 && diff < 7) return dayName(date);
  return shortDate(date);
}

/** "dans 25 min", "dans 1 h 10" */
export function inMinutes(minutes: number): string {
  return minutes <= 0 ? "maintenant" : `dans ${formatDuration(minutes)}`;
}
