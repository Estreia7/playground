import { isKnockoutFormat, type GroupGames, type Match, type Pair, type Placement, type Round, type Tournament } from "./types.ts";
import { bestRecord, groupTable, isScored, winnerOf, type Line } from "./standings.ts";
import { groupStageRounds, shuffle, type Rng } from "./schedule.ts";

/* Groups + knockout.

   Fixed pairs are drawn into groups, every pair plays every other pair in its
   group (or fewer of them, or each one twice), and the best of each group go
   through to a knockout: quarter-finals, semi-finals, final. With one group or
   two it can also go straight to the finals, each place played for by those
   level in the groups: the firsts for 1st, the seconds for 3rd. Twelve pairs, say, make two groups of six, the top two
   of each play the semi-finals, and the winners play the final.

   The knockout is never drawn by hand. As soon as the last group score is in,
   the first knockout round appears, and each round after it appears when the
   one before is complete. Until a knockout match has a score, the bracket
   keeps following the table: correcting a group score that changes who went
   through redraws it. Once a knockout match is scored that round stays as it
   is — a result is never thrown away. */

export interface GroupShape {
  groups: number;
  /** Pairs going through from each group. */
  qualifiers: number;
  /** Then the best of those placed just below, when the groups alone don't
      fill the knockout: with three groups, the winners and the best second. */
  wildcards?: number;
}

export const MAX_GROUPS = 8;
/** Pairs in the first match after the groups: quarter-finals, semi-finals, or
    straight to the final. Always a power of two, so nobody gets a bye. */
export const FIRST_ROUNDS = [8, 4, 2] as const;

/** Pairs going through in all. */
export const throughTo = (s: GroupShape): number => s.groups * s.qualifiers + (s.wildcards ?? 0);

/** This many groups filling a first round of `first` pairs, or null when they
    can't: every group sends its winner, and somebody has to go out in each. */
export function shapeFor(pairs: number, groups: number, first: number): GroupShape | null {
  const smallest = Math.floor(pairs / groups);
  const qualifiers = Math.floor(first / groups);
  const wildcards = first - qualifiers * groups;
  // One big group playing quarter-finals would play the same matches twice.
  if (groups < 1 || groups > MAX_GROUPS || qualifiers < 1 || smallest < qualifiers + 1 || (groups === 1 && first === 8)) return null;
  return { groups, qualifiers, ...(wildcards > 0 && { wildcards }) };
}

export function validShape(pairs: number, s: GroupShape): boolean {
  if (![s.groups, s.qualifiers, s.wildcards ?? 0].every(Number.isInteger)) return false;
  const first = FIRST_ROUNDS.find((f) => f === throughTo(s));
  const real = first && shapeFor(pairs, s.groups, first);
  return !!real && real.qualifiers === s.qualifiers && (real.wildcards ?? 0) === (s.wildcards ?? 0);
}

/** What can follow this many groups, biggest first. */
export const shapesOf = (pairs: number, groups: number): GroupShape[] =>
  FIRST_ROUNDS.map((first) => shapeFor(pairs, groups, first)).filter((s) => s !== null);

export const groupShapes = (pairs: number): GroupShape[] => Array.from({ length: MAX_GROUPS }, (_, i) => shapesOf(pairs, i + 1)).flat();

/** The shape to start from: two groups and semi-finals whenever there are six
    pairs or more, one group below that. */
export function defaultShape(pairs: number): GroupShape | null {
  return shapeFor(pairs, 2, 4) ?? shapeFor(pairs, 1, 4) ?? shapeFor(pairs, 1, 2);
}

/** How many matches each pair can be given in the groups. Only numbers that
    come out the same for everybody: in a group of five nobody can play three. */
export function gameOptions(pairs: number, groups: number): GroupGames[] {
  const sizes = groupSizes(pairs, groups);
  const [big, small] = [sizes[0], sizes[sizes.length - 1]];
  const out: GroupGames[] = [];
  for (let k = 2; k < small; k++) if (k < big - 1 && sizes.every((s) => (s * k) % 2 === 0)) out.push(k);
  out.push("all");
  if (big <= 5) out.push("twice");
  return out;
}

/** What the organiser picked; whatever stops fitting falls back to the usual. */
export interface GroupChoice {
  groups?: number;
  /** Pairs in the first round after the groups. */
  first?: number;
  games?: GroupGames;
}

/** A choice made to fit this many pairs, with what else could be picked. */
export function groupPlan(pairs: number, c: GroupChoice = {}) {
  const usual = defaultShape(pairs);
  if (!usual) return null;
  const counts = Array.from({ length: MAX_GROUPS }, (_, i) => i + 1).filter((g) => shapesOf(pairs, g).length > 0);
  const groups = counts.find((g) => g === c.groups) ?? usual.groups;
  const shapes = shapesOf(pairs, groups);
  const pick = (first?: number) => shapes.find((s) => throughTo(s) === first);
  const shape = pick(c.first) ?? pick(4) ?? shapes[0];
  const options = gameOptions(pairs, groups);
  return { shape, shapes, counts, games: options.find((g) => g === c.games) ?? "all", options, first: throughTo(shape) };
}

/** How many pairs go into each group: as even as the numbers allow, bigger first. */
export function groupSizes(pairs: number, groups: number): number[] {
  return Array.from({ length: groups }, (_, g) => Math.floor(pairs / groups) + (g < pairs % groups ? 1 : 0));
}

/** Knockout rounds after the groups: 1 for a final only, 2 with semi-finals… */
export function knockoutRounds(s: GroupShape): number {
  return Math.round(Math.log2(throughTo(s)));
}

export function plannedGroupRounds(pairs: number, s: GroupShape, courts: number, games?: GroupGames): number {
  return groupStageRounds(groupSizes(pairs, s.groups), courts, games) + knockoutRounds(s);
}

/** Draws the pairs into groups at random, dealt so group sizes differ by one at most. */
export function drawGroups(teams: readonly Pair[], groups: number, rng: Rng): Pair[][] {
  const out: Pair[][] = Array.from({ length: groups }, () => []);
  shuffle(teams, rng).forEach((p, i) => out[i % groups].push(p));
  return out;
}

export const groupLetter = (g: number) => String.fromCharCode(65 + g);

/** Who meets whom in the first knockout round, by seed. Seeds are every group
    winner (A, B, …), then every runner-up, and so on. */
export const BRACKET: Record<number, [number, number][]> = {
  2: [[1, 2]],
  4: [
    [1, 4],
    [2, 3],
  ],
  8: [
    [1, 8],
    [3, 6],
    [2, 7],
    [4, 5],
  ],
};

/** One side of a match right after the groups: the group place that fills it
    ("1st of A"), and who holds that place right now. */
export interface Seed {
  place: number;
  /** Null for the best of a place across groups, whichever group that is. */
  group: number | null;
  /** Null until the group has a result: before that nobody holds a place. */
  holder: Pair | null;
}

/** A table with a result in it. Without one, its order means nothing. */
const started = (table: Line[]) => table.some((l) => l.played > 0);

/** The matches right after the groups, by the place they are for: the first
    knockout round, or straight finals. Read from the tables as they stand, so
    what is shown before the draw is what the draw will be. */
export function opening(t: Tournament): { place: number; matches: [Seed, Seed][] }[] {
  const tables = (t.groups ?? []).map((_, g) => groupTable(t, g));
  const at = (g: number, p: number): Seed => ({ place: p + 1, group: g, holder: (started(tables[g] ?? []) && (tables[g][p]?.ids as Pair | undefined)) || null });
  const first = koSize(t);

  if (first === 2) {
    return koPlaces(2, t.placement, t.teams?.length ?? 0)[0].places.map((place) => {
      const k = (place - 1) / 2;
      return { place, matches: [tables.length === 1 ? [at(0, k * 2), at(0, k * 2 + 1)] : [at(0, k), at(1, k)]] };
    });
  }

  const q = t.qualifiers ?? 0;
  const seeds: { seed: Seed; from: number }[] = [];
  for (let p = 0; p < q; p++) tables.forEach((_, g) => seeds.push({ seed: at(g, p), from: g }));
  bestNext(t, tables).forEach(({ g }) => seeds.push({ seed: { ...at(g, q), group: null, ...(!tables.every(started) && { holder: null }) }, from: g }));

  const pairing = BRACKET[seeds.length];
  if (!pairing) return [];
  // Two pairs from the same group don't meet again straight away if the lower
  // seeds can be moved around to avoid it.
  const top = pairing.map(([x]) => seeds[x - 1]);
  const clashes = (low: typeof seeds) => low.filter((s, i) => s.from === top[i].from).length;
  const best = orders(pairing.map(([, y]) => seeds[y - 1])).reduce((x, y) => (clashes(y) < clashes(x) ? y : x));
  return [{ place: 1, matches: top.map((s, i) => [s.seed, best[i].seed]) }];
}

/** The best of those placed just below the ones going through. Groups can
    differ by one pair, so they are told apart per match played. */
function bestNext(t: Tournament, tables: Line[][]): { line: Line; g: number }[] {
  const q = t.qualifiers ?? 0;
  return tables
    .flatMap((table, g) => (table[q] ? [{ line: table[q], g }] : []))
    .sort((x, y) => bestRecord(x.line, y.line) || x.g - y.g)
    .slice(0, t.wildcards ?? 0);
}

/** Who would go through from the groups as the tables stand, by line key.
    Nobody yet from a group without results. */
export function goingThrough(t: Tournament): Set<string> {
  const tables = (t.groups ?? []).map((_, g) => groupTable(t, g));
  const best = tables.every(started) ? bestNext(t, tables).map((x) => x.line) : [];
  return new Set([...tables.filter(started).flatMap((x) => x.slice(0, t.qualifiers ?? 0)), ...best].map((l) => l.key));
}

/** Every order of a few things, the one given first. */
function orders<T>(items: T[]): T[][] {
  if (items.length < 2) return [items];
  return items.flatMap((x, i) => orders(items.filter((_, j) => j !== i)).map((rest) => [x, ...rest]));
}

/** Who plays what right after the groups, or null while the group stage still
    has matches to play. */
function qualified(t: Tournament): Block[] | null {
  if (!t.rounds.filter((r) => !r.ko).every((r) => r.matches.every(isScored))) return null;
  const blocks = opening(t).map(({ place, matches }) => ({ place, entrants: matches.flat().map((s) => s.holder) }));
  if (blocks.length === 0 || blocks.some((b) => b.entrants.includes(null))) return null;
  return blocks as Block[];
}

/** How many pairs the knockout starts with; 0 when there is none. */
export const koSize = (t: Pick<Tournament, "format" | "teams" | "groups" | "qualifiers" | "wildcards">): number =>
  t.format === "knockout"
    ? (t.teams?.length ?? 0)
    : t.groups
      ? throughTo({ groups: t.groups.length, qualifiers: t.qualifiers ?? 0, wildcards: t.wildcards })
      : 0;

/** Straight to the knockout works without byes for these many pairs. */
export const KNOCKOUT_PAIRS = [4, 8];

const goesOn = (placement: Placement | undefined, place: number) => placement === "all" || (placement === "third" && place === 3);

/** The places at stake in each round, the way to the final first. In a round
    of `ko`, every one of them is fought over by `ko` pairs: with everyone
    playing on, the semi-finals sit beside two matches for places 5 to 8.
    Groups that go straight to the final (`pairs` in them) can have a match
    for every other place in that same round. */
export function koPlaces(first: number, placement: Placement | undefined, pairs = 0): { ko: number; places: number[] }[] {
  if (first === 2) {
    const places = Array.from({ length: Math.max(1, Math.floor(pairs / 2)) }, (_, i) => i * 2 + 1);
    return [{ ko: 2, places: places.filter((p) => p === 1 || goesOn(placement, p)) }];
  }
  const out: { ko: number; places: number[] }[] = [];
  let places = [1];
  for (let ko = first; ko >= 2; ko /= 2) {
    out.push({ ko, places });
    places = [...places, ...places.map((p) => p + ko / 2).filter((p) => goesOn(placement, p))].sort((x, y) => x - y);
  }
  return out;
}

/** Pairs still playing for the same places, in bracket order. */
interface Block {
  place: number;
  entrants: Pair[];
}

function knockoutRound(blocks: Block[], ko: number, existing: Round | undefined, courts: number, newId: () => string): Round {
  const matches: Match[] = [];
  for (const { place, entrants } of blocks) {
    for (let k = 0; k * 2 < entrants.length; k++) {
      const n = matches.length;
      matches.push({
        // Kept when the round is redrawn, so a score sheet left open still saves.
        id: existing?.matches[n]?.id ?? newId(),
        court: (n % Math.max(1, courts)) + 1,
        a: entrants[k * 2],
        b: entrants[k * 2 + 1],
        scoreA: null,
        scoreB: null,
        ...(place > 1 && { place }),
      });
    }
  }
  return { n: 0, matches, byes: [], ko };
}

/** Where a finished round sends everyone, or null while it is being played. */
function after(round: Round, ko: number, placement: Placement | undefined): Block[] | null {
  const blocks = new Map<number, Pair[]>();
  for (const m of round.matches) {
    const w = winnerOf(m);
    if (!w) return null;
    const place = m.place ?? 1;
    const send = (to: number, pair: Pair) => blocks.set(to, [...(blocks.get(to) ?? []), pair]);
    send(place, w === "a" ? m.a : m.b);
    if (goesOn(placement, place + ko / 2)) send(place + ko / 2, w === "a" ? m.b : m.a);
  }
  return [...blocks].map(([place, entrants]) => ({ place, entrants })).sort((x, y) => x.place - y.place);
}

/** The first round of a straight knockout, as drawn. */
export function firstKnockoutRound(teams: readonly Pair[], courts: number, rng: Rng, newId: () => string): Round {
  return { ...knockoutRound([{ place: 1, entrants: shuffle(teams, rng) }], teams.length, undefined, courts, newId), n: 1 };
}

/** Brings the knockout in line with the results: draws the rounds that can now
    be drawn, redraws those not started whose pairs have changed, and drops
    those not started that can no longer be drawn (a group score was cleared).
    The first round of a straight knockout is the draw itself: it stays. */
export function refreshBracket(t: Tournament, newId: () => string): Tournament {
  if (!isKnockoutFormat(t.format)) return t;
  const rounds = t.rounds.filter((r) => !r.ko);
  const first = koSize(t);
  let blocks: Block[] | null = t.format === "groups" ? qualified(t) : null;
  for (let ko = first; ko >= 2; ko /= 2) {
    const existing = t.rounds.find((r) => r.ko === ko);
    let round: Round | null = null;
    if (existing && (existing.matches.some(isScored) || (t.format === "knockout" && ko === first))) round = existing;
    else if (blocks) round = knockoutRound(blocks, ko, existing, t.courts, newId);
    if (!round) {
      blocks = null;
      continue;
    }
    rounds.push({ ...round, n: rounds.length + 1 });
    blocks = after(round, ko, t.placement);
  }
  return { ...t, rounds };
}

/** The first knockout round not drawn yet (8, 4 or 2 pairs left), or null
    once the final is drawn. Used to say what comes next. */
export function nextKnockout(t: Tournament): number | null {
  const first = koSize(t);
  for (let ko = first; ko >= 2; ko /= 2) if (!t.rounds.some((r) => r.ko === ko)) return ko;
  return null;
}
