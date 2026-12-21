/* When a tournament is played: a calendar day ("2026-12-27") and a clock time
   ("21:00"), kept as written. They are the time on the wall at the court, so
   they are never converted between time zones: a player opening the invite
   abroad must read the same hour as everyone else. */

/** How long before the start players are asked to arrive. */
export const ARRIVE_EARLY_MIN = 15;

export function validDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T12:00:00Z");
  // "2026-02-30" rolls over to March; coming back different means no such day.
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const validTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** The time players should be there: 15 minutes before the start. */
export function arrivalTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const total = (h * 60 + m - ARRIVE_EARLY_MIN + 1440) % 1440;
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}

const locale = (lang: "pt" | "en") => (lang === "pt" ? "pt-PT" : "en-GB");
// Noon UTC, read back in UTC: the same calendar day everywhere.
const day = (date: string, lang: "pt" | "en", o: Intl.DateTimeFormatOptions) =>
  new Date(date + "T12:00:00Z").toLocaleDateString(locale(lang), { ...o, timeZone: "UTC" });

/** "Domingo, 27 de dezembro de 2026" */
export function longDate(date: string, lang: "pt" | "en"): string {
  const s = day(date, lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "27 dez" */
export const shortDate = (date: string, lang: "pt" | "en") => day(date, lang, { day: "numeric", month: "short" });

/** Today on this device's calendar. */
export function today(): string {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
}

/** Days from one calendar day to another: 0 the same day, negative if past. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / 86_400_000);

/** The pieces of a calendar leaf: "dom", "27", "dez". */
export const leaf = (date: string, lang: "pt" | "en") => ({
  weekday: day(date, lang, { weekday: "short" }).replace(".", ""),
  day: String(Number(date.slice(8))),
  month: day(date, lang, { month: "short" }).replace(".", ""),
});
