import { findInvite } from "./actions.ts";
import { publicTournament } from "./live.ts";
import { playerStats, type Result, type Tally, type TournamentLine } from "./playerStats.ts";
import { clubRanking } from "./standings.ts";
import type { Club, Tournament } from "./types.ts";

/* What a player's invite page is sent. The link is public (it travels in a
   WhatsApp message), so this is an allowlist: the tournament without anyone's
   invite link, the names of the people in it, and when each one confirmed.
   Never contacts, never another player's link.

   It also carries this player's own record, and how they have done with and
   against the people in this tournament. Nobody else's numbers, and nobody
   who isn't playing: a partner from another day is not named. */

export interface Meeting {
  playerId: string;
  with: { played: number; won: number };
  against: { played: number; won: number };
}

export interface Profile {
  total: Tally;
  tournaments: number;
  titles: number;
  podiums: number;
  currentStreak: number;
  /** Last matches, newest first. */
  recentForm: Result[];
  /** Place in the club ranking, once they have one. */
  rank: { place: number; of: number } | null;
  /** Latest finished tournaments, newest first. */
  history: TournamentLine[];
  /** Only people they have met before. */
  meetings: Meeting[];
}

const HISTORY = 5;

function profile(club: Club, me: string, ids: readonly string[]): Profile {
  const s = playerStats(club, me);
  const ranking = clubRanking(club);
  const place = ranking.findIndex((l) => l.playerId === me);
  const count = (list: typeof s.partners, id: string) => {
    const l = list.find((x) => x.playerId === id);
    return { played: l?.played ?? 0, won: l?.won ?? 0 };
  };
  return {
    total: s.total,
    tournaments: s.tournaments,
    titles: s.titles,
    podiums: s.podiums,
    currentStreak: s.currentStreak,
    recentForm: s.recentForm,
    rank: place >= 0 ? { place: place + 1, of: ranking.length } : null,
    history: s.history.slice(0, HISTORY),
    meetings: ids
      .filter((id) => id !== me)
      .map((id) => ({ playerId: id, with: count(s.partners, id), against: count(s.opponents, id) }))
      .filter((m) => m.with.played + m.against.played > 0),
  };
}

export type InviteSnapshot =
  | {
      state: "ok";
      /** Whose link this is. */
      me: string;
      tournament: Tournament;
      names: Record<string, string>;
      /** Photo ids, for the players who have one. */
      photos: Record<string, string>;
      /** When each player confirmed, or null while they haven't. */
      confirmed: Record<string, string | null>;
      /** The live screen's code, while it is switched on. */
      live: string | null;
      profile: Profile;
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
    photos: Object.fromEntries(club.players.flatMap((p) => (ids.has(p.id) && p.photo ? [[p.id, p.photo]] : []))),
    confirmed: Object.fromEntries(t.playerIds.map((id) => [id, t.invites?.[id]?.acceptedAt ?? null])),
    live: t.live?.on && t.status !== "pending" ? t.live.code : null,
    profile: profile(club, playerId, t.playerIds),
  };
}
