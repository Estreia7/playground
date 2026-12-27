/* The whole padel club lives in one small document: the people who have ever
   played, and every tournament they played in. Standings and the all-time
   ranking are never stored — they are worked out from match scores every time,
   so correcting a score from three tournaments ago fixes the ranking too. */

export type Format = "americano" | "mexicano" | "teams" | "groups" | "knockout";

/** Formats played in fixed pairs, where a pair holds two places in the table. */
export const isPairFormat = (f: Format) => f === "teams" || f === "groups" || f === "knockout";
/** Formats that end in a final, so some matches must have a winner. */
export const isKnockoutFormat = (f: Format) => f === "groups" || f === "knockout";

/** Who keeps playing after losing a knockout match: nobody, the two beaten
    semi-finalists (for third place), or everyone, down to the last place. */
export type Placement = "none" | "third" | "all";

/** How many group matches each pair plays: that many, one against every other
    pair in the group, or two against each. */
export type GroupGames = number | "all" | "twice";

/** What was agreed about each match. See rules.ts. */
export interface Rules {
  play: "points" | "time" | "set" | "sets" | "free";
  /** "time": how long a match lasts. */
  minutes?: number;
  /** "set": games to win it. */
  games?: number;
  /** What settles a level match (for "sets", what the third set is). */
  tie?: "tiebreak" | "golden" | "draw" | "game" | "supertb" | "set";
  /** At 40–40: one golden point, or advantages. */
  deuce?: "golden" | "adv";
}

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
    pages can point it out. Values as stored: a venue id, a day, an hour.
    For a player replaced, the two names, since who left is no longer in it. */
export interface Change {
  /** When it was changed (ISO). */
  at: string;
  field: "name" | "venue" | "date" | "time" | "format" | "rules" | "player" | "pairs";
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
  /** Knockout only, for matches between pairs already beaten: the best place
      it can give. 3 is the match for third; the way to the final has none. */
  place?: number;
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
  /** Older tournaments don't have them. */
  rules?: Rules;
  /** Knockout matches for the places below the final. Missing means none. */
  placement?: Placement;
  courts: number;
  playerIds: string[];
  /** Fixed pairs, for the "teams", "groups" and "knockout" formats. */
  teams?: Pair[];
  /** "groups" format: the pairs drawn into each group (0 = A). */
  groups?: Pair[][];
  /** "groups" format: how many pairs from each group go through. */
  qualifiers?: number;
  /** "groups" format: how many more go through, the best of those placed just
      below. Three groups need one to fill the semi-finals. Missing means none. */
  wildcards?: number;
  /** "groups" format. Missing means "all". */
  groupGames?: GroupGames;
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
  /** Draw the matches as soon as the last player confirms. Missing means yes,
      except with fixed pairs: those are settled first, with everyone in. */
  autoDraw?: boolean;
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
  /** A square photo of the winners, taken once it is over. Kept if the
      tournament is opened again, shown only while it is finished. */
  winnersPhoto?: string;
}

/** Whether the last player to confirm sets off the draw. */
export const drawsItself = (t: Pick<Tournament, "autoDraw" | "format">) => t.autoDraw ?? !isPairFormat(t.format);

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
