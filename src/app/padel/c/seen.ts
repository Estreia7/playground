import type { Tournament } from "../core/types.ts";

/* Whether this device has already watched a draw: a player's by their link, the
   organiser's by the tournament. Where storage is blocked it simply plays again
   next visit. */
const key = (id: string) => `padel-draw-seen:${id}`;

/** A new draw is a new ceremony. */
const drawn = (t: Tournament) => (t.draws ? `:${t.draws}` : "");
export const organiserKey = (t: Tournament) => `organiser:${t.id}${drawn(t)}`;
export const playerKey = (token: string, t: Tournament) => token + drawn(t);

export function hasSeen(id: string) {
  try {
    return localStorage.getItem(key(id)) !== null;
  } catch {
    return false;
  }
}

export function markSeen(id: string) {
  try {
    localStorage.setItem(key(id), "1");
  } catch {
    // private browsing; the page's own state still closes it for this visit
  }
}
