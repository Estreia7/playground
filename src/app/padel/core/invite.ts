import { findInvite } from "./actions.ts";
import { publicTournament } from "./live.ts";
import type { Club, Tournament } from "./types.ts";

/* What a player's invite page is sent. The link is public (it travels in a
   WhatsApp message), so this is an allowlist: the tournament without anyone's
   invite link, the names of the people in it, and when each one confirmed.
   Never contacts, never another player's link. */

export type InviteSnapshot =
  | {
      state: "ok";
      /** Whose link this is. */
      me: string;
      tournament: Tournament;
      names: Record<string, string>;
      /** When each player confirmed, or null while they haven't. */
      confirmed: Record<string, string | null>;
      /** The live screen's code, while it is switched on. */
      live: string | null;
    }
  | { state: "missing" };

export function inviteSnapshot(club: Club, token: string): InviteSnapshot {
  const found = findInvite(club, token);
  if (!found) return { state: "missing" };
  const { t, playerId } = found;
  const ids = new Set(t.playerIds);
  return {
    state: "ok",
    me: playerId,
    tournament: publicTournament(t),
    names: Object.fromEntries(club.players.filter((p) => ids.has(p.id)).map((p) => [p.id, p.name])),
    confirmed: Object.fromEntries(t.playerIds.map((id) => [id, t.invites?.[id]?.acceptedAt ?? null])),
    live: t.live?.on && t.status !== "pending" ? t.live.code : null,
  };
}
