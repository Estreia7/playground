/* Whether this device has already watched a draw: a player's by their link, the
   organiser's by the tournament. Where storage is blocked it simply plays again
   next visit. */
const key = (id: string) => `padel-draw-seen:${id}`;

export const organiserKey = (tournamentId: string) => `organiser:${tournamentId}`;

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
