import { ARRIVE_EARLY_MIN, arrivalTime } from "./when.ts";
import { venueName, type Tournament } from "./types.ts";

/* The tournament as a calendar file, for the "add to calendar" button.

   The time is written without a zone ("floating"), like everywhere else here:
   it is the hour on the wall at the court. Nobody records how long a
   tournament lasts, so the calendar blocks two hours. */

const BLOCK = "PT2H";
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n");

/** Lines over 75 bytes are folded, as the format asks. */
function fold(line: string): string {
  const out: string[] = [];
  let part = "";
  let bytes = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (bytes + n > 73) {
      out.push(part);
      part = "";
      bytes = 0;
    }
    part += ch;
    bytes += n;
  }
  return [...out, part].join("\r\n ");
}

export function calendarFile(t: Tournament): string | null {
  if (!t.date || !t.time) return null;
  const venue = venueName(t.venue);
  const stamp = t.createdAt.replace(/[-:]/g, "").replace(/\.\d+/, "");
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Bora Padel//PT",
      "BEGIN:VEVENT",
      `UID:padel-${t.id}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${t.date.replace(/-/g, "")}T${t.time.replace(":", "")}00`,
      `DURATION:${BLOCK}`,
      `SUMMARY:${esc("Padel: " + t.name)}`,
      ...(venue ? [`LOCATION:${esc(venue + ", Albufeira")}`] : []),
      `DESCRIPTION:${esc(`Chegar às ${arrivalTime(t.time)}, ${ARRIVE_EARLY_MIN} minutos antes.`)}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}
