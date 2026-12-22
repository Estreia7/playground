import { isPairFormat, type Tournament } from "../core/types.ts";

/* The draw, cut into the order it is shown in. Pure: it only rearranges what
   the server already drew, so the ceremony can never disagree with the page
   underneath it.

   What is dealt depends on what the draw actually decided. With groups, that
   is which group each fixed pair fell into. With fixed pairs, who meets whom
   first. With individuals, each player's court and partner. */

export type Board =
  { kind: "group"; group: number; slots: string[][] } | { kind: "court"; court: number; slots: string[][] } | { kind: "rest"; slots: string[][] };

export interface Step {
  board: number;
  slot: number;
  /** Player ids on this ball: one player, or a fixed pair. */
  ids: string[];
  mine: boolean;
}

export interface Opening {
  round: number;
  court: number;
  group?: number;
  /** Me first, then my partner. */
  us: string[];
  them: string[];
}

export interface Reveal {
  boards: Board[];
  steps: Step[];
  /** My first match, or null when it isn't drawn yet. */
  opening: Opening | null;
  /** I sit out the first round. */
  resting: boolean;
}

/** `me` is the player watching, or null for the organiser, who has no ball or
    match of their own in it. */
export function buildReveal(t: Tournament, me: string | null): Reveal {
  const first = t.rounds[0];
  const single = (ids: readonly string[]) => ids.map((id) => [id]);
  let boards: Board[];

  if (t.groups) {
    boards = t.groups.map((g, group) => ({ kind: "group", group, slots: g.map((pair) => [...pair]) }));
  } else {
    const fixed = isPairFormat(t.format);
    const byes = first?.byes ?? [];
    boards = (first?.matches ?? []).map((m) => ({
      kind: "court",
      court: m.court,
      slots: fixed ? [[...m.a], [...m.b]] : single([...m.a, ...m.b]),
    }));
    if (byes.length > 0) {
      const pairs = (t.teams ?? []).filter((p) => byes.includes(p[0])).map((p) => [...p]);
      boards.push({ kind: "rest", slots: fixed && pairs.length > 0 ? pairs : single(byes) });
    }
  }

  const steps: Step[] = [];
  const add = (board: number, slot: number) => {
    const ids = boards[board].slots[slot];
    if (ids) steps.push({ board, slot, ids, mine: me !== null && ids.includes(me) });
  };
  if (t.groups) {
    // One pair into each group in turn, the way a real draw goes round the pots.
    const deepest = Math.max(0, ...boards.map((b) => b.slots.length));
    for (let slot = 0; slot < deepest; slot++) boards.forEach((_, b) => add(b, slot));
  } else {
    boards.forEach((b, i) => b.slots.forEach((_, slot) => add(i, slot)));
  }

  let opening: Opening | null = null;
  for (const r of t.rounds) {
    if (me === null) break;
    const m = r.matches.find((x) => x.a.includes(me) || x.b.includes(me));
    if (!m) continue;
    const [us, them] = m.a.includes(me) ? [m.a, m.b] : [m.b, m.a];
    opening = {
      round: r.n,
      court: m.court,
      ...(m.group !== undefined && { group: m.group }),
      us: [me, ...us.filter((id) => id !== me)],
      them: [...them],
    };
    break;
  }

  return { boards, steps, opening, resting: me !== null && !!first?.byes.includes(me) };
}

/** When each ball leaves the orb, in ms from the start of the deal. A small
    draw takes its time over every name; forty players go in a quick patter, so
    nobody waits longer than about seven seconds. My own ball holds the room. */
export const FLIGHT_MS = 440;
const DEAL_MS = 6000;
const HOLD_MS = 900;

export function schedule(steps: readonly Step[]): { launch: number[]; total: number } {
  const gap = Math.min(720, Math.max(130, DEAL_MS / Math.max(1, steps.length)));
  const launch: number[] = [];
  let at = 0;
  for (const s of steps) {
    launch.push(Math.round(at));
    at += gap + (s.mine ? HOLD_MS : 0);
  }
  return { launch, total: Math.round(at + FLIGHT_MS) };
}
