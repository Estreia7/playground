import { bracket, placementSlots } from "../core/live.ts";
import type { Round, Tournament } from "../core/types.ts";

/* The whole tournament on one landscape A4 page, for groups that lead to a
   final: every group match on the left, and on the right who is in each group
   and the road to the final, drawn from the first day even though nobody holds
   those places yet.

   A page has one size, so here it is the type that gives way: the largest
   letters that fit are used, down to the smallest a person can still read.
   Below that there is no page, and the tournament goes out as the usual tall
   images. Like paginate.ts, every height is worked out and none is measured:
   every line of text in the image is a single line. */

export const A4 = { width: 1754, height: 1240, pad: 52, footer: 56, gap: 40 } as const;
/** The photo at the top, tall when there is room for it. A bigger tournament
    gives most of it up rather than its letters. */
export const HEADERS = [300, 186] as const;
/** Below this, names are worth more than the tall photo. */
const COMFORT = 26;
const bodyOf = (header: number) => A4.height - header - A4.footer - 28;

/** The sizes a knockout drawing is made with. */
export interface BracketShape {
  width: number;
  heading: number;
  headingSize: number;
  match: number;
  gap: number;
  /** Room between two rounds, for the lines that join them. */
  join: number;
  /** Letters of the names. */
  size: number;
  /** The strip above the names that says the court; without one, the court
      goes where the score will be. */
  label: number;
}

export interface Overview {
  header: number;
  /** What is left for the content, between the header and the footer. */
  body: number;
  /** The group rounds, in one column or two. */
  columns: Round[][];
  /** Width of the matches' side, and of the other one. */
  games: { width: number; size: number; line: number; row: number; gap: number; heading: number; roundGap: number };
  side: { width: number; legend: number };
  groups: { cols: 1 | 2; size: number; line: number; row: number; heading: number; gap: number };
  bracket: BracketShape;
}

/** Letters small enough for a text to fit its space on one line, never bigger
    than `size`. Geist's letters are a little over half as wide as they are tall. */
export const fitText = (text: string, width: number, size: number, letter = 0.555): number =>
  Math.min(size, Math.max(14, Math.floor(width / (text.length * letter))));

export const lineOf = (size: number) => Math.ceil(size * 1.2);
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

/** Height of a knockout drawing: the way to the final, then the other places. */
export function drawingHeight(t: Tournament, s: Pick<BracketShape, "heading" | "match" | "gap">): number {
  const rounds = bracket(t);
  if (rounds.length === 0) return 0;
  const rows = Math.ceil(placementSlots(t).length / rounds.length);
  return s.heading + rounds[0].length * (s.match + s.gap) + rows * (s.heading + s.match + s.gap);
}

type Games = Overview["games"];
export const gamesHeight = (rounds: Round[], g: Games): number =>
  sum(rounds.map((r) => g.heading + r.matches.length * (g.row + g.gap))) + Math.max(0, rounds.length - 1) * g.roundGap;

function gamesFit(rounds: Round[], width: number, body: number): Pick<Overview, "columns" | "games"> | null {
  const matches = (rs: Round[]) => sum(rs.map((r) => r.matches.length));
  for (let size = 34; size >= 19; size--) {
    const line = lineOf(size);
    const games: Games = { width, size, line, row: line * 2 + 8, gap: 6, heading: 46, roundGap: 14 };
    // Half the width has no room for a name in bigger letters.
    const splits = [[rounds], ...(size > 20 ? [] : rounds.slice(1).map((_, i) => [rounds.slice(0, i + 1), rounds.slice(i + 1)]))];
    const tallest = (cols: Round[][]) => Math.max(...cols.map((c) => gamesHeight(c, games)));
    const columns = splits.reduce((a, b) => (tallest(b) < tallest(a) ? b : a));
    const spare = body - tallest(columns);
    if (spare < 0) continue;
    // A small tournament breathes instead of leaving the page half empty.
    return { columns, games: { ...games, row: games.row + Math.min(36, Math.floor(spare / Math.max(...columns.map(matches), 1))) } };
  }
  return null;
}

/** Height of the groups: side by side in twos when there is more than one. */
export function groupsHeight(t: Tournament, g: Overview["groups"]): number {
  const sizes = (t.groups ?? []).map((x) => x.length);
  let h = 0;
  for (let i = 0; i < sizes.length; i += g.cols) h += g.heading + Math.max(...sizes.slice(i, i + g.cols)) * g.row + g.gap;
  return h;
}

function sideFit(t: Tournament, width: number, body: number): Pick<Overview, "groups" | "bracket" | "side"> | null {
  const rounds = bracket(t).length;
  const cols = (t.groups ?? []).length > 1 ? 2 : 1;
  for (let s = 28; s >= 18; s--) {
    const gs = Math.min(s, cols === 1 ? 26 : 21);
    const line = lineOf(gs);
    // Four groups over quarter-finals only just fit: small letters, small gaps.
    const tight = s < 20;
    const legend = tight ? 34 : 40;
    const groups = { cols, size: gs, line, row: cols === 1 ? line + 22 : line * 2 + (tight ? 10 : 12), heading: tight ? 42 : 46, gap: 14 } as const;
    const size = Math.min(s, [28, 22, 19][rounds - 1] ?? 18);
    const shape: BracketShape = {
      width,
      heading: tight ? 40 : 44,
      headingSize: rounds === 3 ? 21 : 26,
      match: lineOf(size) * 4 + 18,
      gap: tight ? 8 : 10,
      join: rounds === 2 ? 44 : 28,
      size,
      label: 0,
    };
    const spare = body - groupsHeight(t, groups) - legend - drawingHeight(t, shape);
    if (spare < 0) continue;
    // What is left over goes to the groups first, then to the final stage.
    const rowsOf = (g: typeof groups) => (groupsHeight(t, { ...g, row: g.row + 1 }) - groupsHeight(t, g)) || 1;
    const more = Math.min(16, Math.floor(spare / 2 / rowsOf(groups)));
    const cards = drawingHeight(t, { ...shape, match: shape.match + 1 }) - drawingHeight(t, shape);
    const taller = Math.min(40, Math.floor((spare - more * rowsOf(groups)) / cards));
    return { side: { width, legend }, groups: { ...groups, row: groups.row + more }, bracket: { ...shape, match: shape.match + taller } };
  }
  return null;
}

/** The page's layout, or null when the tournament doesn't have one: another
    format, nothing drawn yet, or too much to read on a single page. */
export function overview(t: Tournament): Overview | null {
  const rounds = t.rounds.filter((r) => !r.ko).map((r) => ({ ...r, matches: [...r.matches].sort((a, b) => a.court - b.court) }));
  const stages = bracket(t).length;
  if (t.format !== "groups" || !t.groups?.length || rounds.length === 0 || stages === 0) return null;
  const width = stages === 3 ? 780 : 660;
  for (const header of HEADERS) {
    const body = bodyOf(header);
    const side = sideFit(t, width, body);
    const games = gamesFit(rounds, A4.width - A4.pad * 2 - A4.gap - width, body);
    if (side && games && (games.games.size >= COMFORT || header === HEADERS[HEADERS.length - 1])) return { header, body, ...games, ...side };
  }
  return null;
}
