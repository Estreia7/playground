import { isPairFormat, type Match, type Pair, type Round, type Tournament } from "./types.ts";
import { BRACKET, koPlaces, koSize } from "./groups.ts";
import { groupTable, isScored, winnerOf } from "./standings.ts";

/* The live screen: what it is sent, and what it works out from that.

   The screen is public — anyone with the short link sees it — so the server
   sends it one tournament and the names of the people in it, never the club.
   Everything else here is derived from match scores, like the standings, and
   counts the tournament as it stands, unfinished matches left out. */

export type LiveSnapshot =
  | { state: "on"; tournament: Tournament; names: Record<string, string> }
  /** The organiser switched the screen off. The page waits and comes back on
      by itself when it is switched on again. */
  | { state: "off"; name: string }
  /** Still waiting for the players to confirm: nothing to show yet. */
  | { state: "waiting"; name: string }
  | { state: "missing" };

/** A tournament as public pages may see it: the invite links (each one a
    player's secret) taken out. */
export function publicTournament(t: Tournament): Tournament {
  const { invites: _invites, ...rest } = t;
  void _invites;
  return rest;
}

/* ── leaders ───────────────────────────────────────────────── */

export interface Leader {
  /** One player, or the two players of a pair. */
  ids: string[];
  played: number;
  won: number;
  pointsFor: number;
  pointsAgainst: number;
}

export interface BiggestWin {
  match: Match;
  round: Pick<Round, "n" | "ko">;
  margin: number;
}

export interface Leaders {
  /** Who has won the most matches: players in Americano and Mexicano, pairs
      when the pairs are fixed. Wins, then difference, then points. */
  wins: Leader[];
  /** The pairs that have scored the most points together. In Americano and
      Mexicano partners change every round, so this is the duo that works. */
  pairs: Leader[];
  biggestWin: BiggestWin | null;
  /** The longest run of wins still going, if anyone is on two or more. */
  streak: { ids: string[]; count: number } | null;
  /** Points played across every scored match. */
  points: number;
}

const key = (ids: readonly string[]) => [...ids].sort().join("|");

export function leaders(t: Tournament, top = 3): Leaders {
  const pairUnit = isPairFormat(t.format);
  const winsBy = new Map<string, Leader>();
  const pairsBy = new Map<string, Leader>();
  const runs = new Map<string, { ids: string[]; count: number }>();
  let biggestWin: BiggestWin | null = null;
  let points = 0;

  const tally = (map: Map<string, Leader>, ids: readonly string[], f: number, a: number) => {
    const k = key(ids);
    let l = map.get(k);
    if (!l) map.set(k, (l = { ids: [...ids], played: 0, won: 0, pointsFor: 0, pointsAgainst: 0 }));
    l.played++;
    l.pointsFor += f;
    l.pointsAgainst += a;
    if (f > a) l.won++;
  };

  // Rounds in playing order, so a streak is the most recent run.
  for (const r of t.rounds) {
    for (const m of r.matches) {
      if (!isScored(m)) continue;
      const a = m.scoreA as number;
      const b = m.scoreB as number;
      points += a + b;
      for (const [side, f, against] of [
        [m.a, a, b],
        [m.b, b, a],
      ] as [Pair, number, number][]) {
        tally(pairsBy, side, f, against);
        const units = pairUnit ? [side as string[]] : side.map((id) => [id]);
        for (const ids of units) {
          tally(winsBy, ids, f, against);
          const k = key(ids);
          const run = runs.get(k) ?? { ids, count: 0 };
          run.count = f > against ? run.count + 1 : 0;
          runs.set(k, run);
        }
      }
      const margin = Math.abs(a - b);
      if (margin > 0 && (!biggestWin || margin > biggestWin.margin)) {
        biggestWin = { match: m, round: { n: r.n, ko: r.ko }, margin };
      }
    }
  }

  const diff = (l: Leader) => l.pointsFor - l.pointsAgainst;
  const wins = [...winsBy.values()]
    .filter((l) => l.won > 0)
    .sort((x, y) => y.won - x.won || diff(y) - diff(x) || y.pointsFor - x.pointsFor)
    .slice(0, top);
  const pairs = [...pairsBy.values()]
    .filter((l) => l.pointsFor > 0)
    .sort((x, y) => y.pointsFor - x.pointsFor || y.won - x.won || diff(y) - diff(x))
    .slice(0, top);
  const best = [...runs.values()].sort((x, y) => y.count - x.count)[0];

  return { wins, pairs, biggestWin, streak: best && best.count >= 2 ? best : null, points };
}

/* ── what is on court ──────────────────────────────────────── */

/** The round being played — the first with a match still to score — and the
    one after it, if it is drawn. */
export function onCourt(t: Tournament): { now: Round | null; next: Round | null } {
  const i = t.rounds.findIndex((r) => !r.matches.every(isScored));
  if (i < 0) return { now: null, next: null };
  return { now: t.rounds[i], next: t.rounds[i + 1] ?? null };
}

/** Matches whose score is different between two versions of a tournament:
    the ones to light up when a result comes in. */
export function changedMatches(before: Tournament | null, after: Tournament): string[] {
  if (!before || before.id !== after.id) return [];
  const old = new Map(before.rounds.flatMap((r) => r.matches).map((m) => [m.id, m]));
  const out: string[] = [];
  for (const m of after.rounds.flatMap((r) => r.matches)) {
    const o = old.get(m.id);
    if (isScored(m) && (!o || o.scoreA !== m.scoreA || o.scoreB !== m.scoreB)) out.push(m.id);
  }
  return out;
}

/** The last `n` scores saved, newest first. Scores saved before timestamps
    existed fall back to play order (later rounds, later courts are newer). */
export function recent(t: Tournament, n = 6): { m: Match; r: Round }[] {
  const all = t.rounds.flatMap((r, ri) => r.matches.map((m, mi) => ({ m, r, order: ri * 1000 + mi })).filter(({ m }) => isScored(m)));
  all.sort((x, y) => {
    const a = x.m.scoredAt ?? "";
    const b = y.m.scoredAt ?? "";
    if (a !== b) return a < b ? 1 : -1;
    return y.order - x.order;
  });
  return all.slice(0, n).map(({ m, r }) => ({ m, r }));
}

/* ── the knockout bracket ──────────────────────────────────── */

/** One side of a bracket match before it is drawn: the group place that will
    fill it ("1st of A"), and who holds that place right now. */
export interface Seed {
  place: number;
  group: number;
  holder: Pair | null;
}

export interface Slot {
  /** Pairs left when this match is played: 8, 4 or 2. */
  ko: number;
  /** Matches between pairs already beaten: the best place it can give. */
  place?: number;
  /** Position among the matches for the same places, top to bottom. */
  index: number;
  match: Match | null;
  /** Before the first knockout round is drawn: where its pairs come from. */
  seeds: [Seed, Seed] | null;
}

/** Every match of the knockout, drawn or not, by round: rounds[0] holds the
    first knockout round. Missing rounds are filled with empty slots so the
    bracket always has its full shape. */
export function bracket(t: Tournament): Slot[][] {
  const groups = t.groups?.length ?? 0;
  const first = koSize(t);
  if (first < 2) return [];
  const tables = Array.from({ length: groups }, (_, g) => groupTable(t, g));
  const seed = (s: number): Seed => {
    const place = Math.floor((s - 1) / groups);
    const group = (s - 1) % groups;
    const line = tables[group][place];
    return { place: place + 1, group, holder: line ? (line.ids as Pair) : null };
  };
  const out: Slot[][] = [];
  for (let ko = first; ko >= 2; ko /= 2) {
    const round = t.rounds.find((r) => r.ko === ko);
    const n = ko / 2;
    out.push(
      Array.from({ length: n }, (_, index) => ({
        ko,
        index,
        match: round?.matches[index] ?? null,
        seeds: ko === first && !round && groups ? ([seed(BRACKET[first][index][0]), seed(BRACKET[first][index][1])] as [Seed, Seed]) : null,
      })),
    );
  }
  return out;
}

/** The matches for the places below the final, drawn or not, by round. */
export function placementSlots(t: Tournament): Slot[] {
  return koPlaces(koSize(t), t.placement).flatMap(({ ko, places }) => {
    const matches = t.rounds.find((r) => r.ko === ko)?.matches ?? [];
    return places.slice(1).flatMap((place) => {
      const own = matches.filter((m) => m.place === place);
      return Array.from({ length: ko / 2 }, (_, index) => ({ ko, place, index, match: own[index] ?? null, seeds: null }));
    });
  });
}

/** Where the two sides of a match not drawn yet will come from: the winners,
    or the losers, of two matches of the round before. */
export function feeders(s: Pick<Slot, "ko" | "index" | "place">): { won: boolean; ko: number; place: number; games: [number, number] } {
  const from = s.ko * 2;
  const place = s.place ?? 1;
  // Places split in halves: 1–4 and 5–8 both come out of 1–8.
  const lost = ((place - 1) / s.ko) % 2 === 1;
  return { won: !lost, ko: from, place: lost ? place - s.ko : place, games: [s.index * 2 + 1, s.index * 2 + 2] };
}

/** Knockout matches still to be drawn. */
export const undrawn = (t: Tournament): number => [...bracket(t).flat(), ...placementSlots(t)].filter((s) => !s.match).length;

/** The pair that won the final, once it has been played. */
export function champions(t: Tournament): Pair | null {
  const final = t.rounds.find((r) => r.ko === 2)?.matches[0];
  const w = final && winnerOf(final);
  return final && w ? (w === "a" ? final.a : final.b) : null;
}
