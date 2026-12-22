/* The whole padel club lives in one small document: the people who have ever
   played, and every tournament they played in. Standings and the all-time
   ranking are never stored — they are worked out from match scores every time,
   so correcting a score from three tournaments ago fixes the ranking too. */

export type Format = "americano" | "mexicano" | "teams" | "groups";

/** Formats played in fixed pairs, where a pair holds two places in the table. */
export const isPairFormat = (f: Format) => f === "teams" || f === "groups";

export type Scoring =
  /** Every match is played to a fixed number of points, split between the
      two sides (the usual Americano rule: 24 points, first serve rotates). */
  | { kind: "points"; total: number }
  /** Free score — games, sets, whatever the group agreed on. */
  | { kind: "games" };

export interface Player {
  id: string;
  name: string;
  createdAt: string;
  /** Contacts, for sending invites. Only the organiser ever sees them. */
  phone?: string;
  email?: string;
  /** Which stored photo is theirs. */
  photo?: string;
}

/** Where tournaments are played. A fixed list for now. */
export const VENUES = [
  { id: "padel-blu", name: "Padel Blu" },
  { id: "albufeira-camping", name: "Albufeira Padel Camping" },
] as const;
export type VenueId = (typeof VENUES)[number]["id"];
export const venueName = (id: string | undefined) => VENUES.find((v) => v.id === id)?.name;
/** Opens the club in the phone's maps. Searched by name, so it stays right if
    the club moves. */
export const venueMap = (id: string | undefined) => {
  const name = venueName(id);
  return name && `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name + ", Albufeira")}`;
};

/** One player's invitation: the secret in their personal link, and when they
    said yes. */
export interface Invite {
  token: string;
  acceptedAt?: string;
}

/** Something the organiser changed after the invites existed, so the players'
    pages can point it out. Values as stored: a venue id, a day, an hour. */
export interface Change {
  /** When it was changed (ISO). */
  at: string;
  field: "name" | "venue" | "date" | "time" | "format";
  /** Missing when it had never been set. */
  from?: string;
  to: string;
}

export type Pair = [string, string];

export interface Match {
  id: string;
  court: number;
  a: Pair;
  b: Pair;
  scoreA: number | null;
  scoreB: number | null;
  /** Group stage only: which group (0 = A) the match belongs to. */
  group?: number;
  /** When the score was last saved (ISO). Older matches don't have it. */
  scoredAt?: string;
}

export interface Round {
  n: number;
  matches: Match[];
  /** Player ids sitting this round out. */
  byes: string[];
  /** Knockout rounds only: how many pairs are left — 8 quarter-finals,
      4 semi-finals, 2 the final. */
  ko?: number;
}

export interface Tournament {
  id: string;
  name: string;
  format: Format;
  scoring: Scoring;
  courts: number;
  playerIds: string[];
  /** Fixed pairs, for the "teams" and "groups" formats. */
  teams?: Pair[];
  /** "groups" format: the pairs drawn into each group (0 = A). */
  groups?: Pair[][];
  /** "groups" format: how many pairs from each group go through. */
  qualifiers?: number;
  /** How many rounds the organiser asked for. Americano and teams schedules
      are drawn up front; Mexicano draws one round at a time up to this; for
      groups it is the group rounds plus the knockout rounds to come. */
  plannedRounds: number;
  rounds: Round[];
  /** "pending": waiting for the players to confirm. Nothing is drawn yet; the
      draw happens when the last one says yes, or when the organiser decides. */
  status: "pending" | "active" | "finished";
  /** Where it is played. Older tournaments don't have it. */
  venue?: VenueId;
  /** The day ("2026-12-27") and start ("21:00"), as on the court's clock.
      Older tournaments don't have them. See when.ts. */
  date?: string;
  time?: string;
  /** Confirmations, by player id. Older tournaments, and ones started without
      asking, don't have them. */
  invites?: Record<string, Invite>;
  /** How many times it has been drawn, so a new draw gets its own ceremony.
      Older tournaments don't have it. */
  draws?: number;
  /** Changes to the details above, oldest first. */
  changes?: Change[];
  /** Groups format: how many groups to draw, kept until the draw. */
  groupCount?: number;
  /** The public live screen: a short code for its link, and whether it is
      showing. The code is made the first time the screen is switched on and
      kept after that, so a link or QR code already handed out keeps working
      when the screen is switched off and on again. */
  live?: { code: string; on: boolean };
  createdAt: string;
  finishedAt?: string;
}

export interface Club {
  version: 1;
  players: Player[];
  tournaments: Tournament[];
}

export const EMPTY_CLUB: Club = { version: 1, players: [], tournaments: [] };

export const LIMITS = {
  minPlayers: 4,
  maxPlayers: 40,
  maxRounds: 40,
  minPointsTotal: 4,
  maxPointsTotal: 64,
  maxGames: 99,
  maxNameLength: 40,
  maxEmailLength: 120,
  maxPhoneLength: 24,
} as const;
