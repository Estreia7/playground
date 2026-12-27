import { bracket, leaders, type Leaders } from "../core/live.ts";
import { finalPlaces, isScored, progress, type Placed } from "../core/standings.ts";
import { isPairFormat, type Match, type Round, type Tournament } from "../core/types.ts";

/* The tournament once it is over, on one upright A4 page: the winners' photo,
   the podium, the final table with everyone in it, and the matches and numbers
   worth remembering.

   As in overview.ts the page has one size and nothing is measured: a big field
   gets smaller rows, a small one a bigger photo and more to tell. */

export const PAGE = { width: 1240, height: 1754, pad: 56, footer: 74, gap: 28 } as const;
/** `low` is for the biggest fields, whose rows need the height. */
const HERO = { low: 690, min: 740, max: 940 };
/** How much taller a card may get to fill the page. */
const STRETCH = 44;
export const PODIUM = 138;
export const HEADING = 50;
export const CARD = { match: 116, note: 98, gap: 14 } as const;
/** Up to this many lines the table is one column, with the cards beside it. */
const ONE_COLUMN = 12;
const ROW = { max: 62 };

export type Card =
  | { kind: "match"; match: Match; round: Round }
  | { kind: "biggest"; win: NonNullable<Leaders["biggestWin"]> }
  | { kind: "streak"; ids: string[]; count: number }
  | { kind: "wins"; ids: string[]; won: number }
  | { kind: "pair"; ids: string[]; points: number }
  | { kind: "totals"; matches: number; points: number };

export const cardHeight = (c: Card) => (c.kind === "match" ? CARD.match : CARD.note);

export interface Finale {
  hero: number;
  /** Height left for the table and the cards. */
  body: number;
  placed: Placed[];
  byAverage: boolean;
  podium: Placed[];
  /** The table, in one column or two. */
  columns: Placed[][];
  row: number;
  /** Added to the height of each card, so both columns end level. */
  taller: { under: number; beside: number };
  /** Under the table, and beside it. With two columns, all go in one strip. */
  under: Card[];
  beside: Card[];
  strip: boolean;
}

/** What is worth telling, the most important first. */
function story(t: Tournament): Card[] {
  const l = leaders(t);
  const played = t.rounds
    .filter((r) => r.ko)
    .flatMap((round) => round.matches.filter(isScored).map((match) => ({ kind: "match" as const, match, round })));
  // The final, then the match for 3rd, then back through the bracket.
  played.sort((a, b) => (a.round.ko as number) - (b.round.ko as number) || (a.match.place ?? 1) - (b.match.place ?? 1));
  const notes: Card[] = [
    ...(l.biggestWin ? [{ kind: "biggest" as const, win: l.biggestWin }] : []),
    ...(l.streak && l.streak.count > 2 ? [{ kind: "streak" as const, ...l.streak }] : []),
    // With fixed pairs the table says this already.
    ...(!isPairFormat(t.format) && l.wins[0] ? [{ kind: "wins" as const, ids: l.wins[0].ids, won: l.wins[0].won }] : []),
    ...(!isPairFormat(t.format) && l.pairs[0] ? [{ kind: "pair" as const, ids: l.pairs[0].ids, points: l.pairs[0].pointsFor }] : []),
    { kind: "totals", matches: progress(t).scored, points: l.points },
  ];
  const [top, rest] = [played.slice(0, 2), played.slice(2)];
  return [...top, ...notes, ...(bracket(t).length ? rest : [])];
}

const stack = (cards: Card[]) => cards.reduce((h, c) => h + cardHeight(c) + CARD.gap, 0);

export function finale(t: Tournament, nameOf?: (id: string) => string): Finale {
  const { placed, byAverage } = finalPlaces(t, nameOf);
  const podium = placed.filter((p, i) => i > 0 && p.place <= 3).slice(0, 3);
  const cards = story(t);
  const rest = PAGE.height - PAGE.footer - (podium.length ? PODIUM + PAGE.gap : 0) - PAGE.gap * 2;
  const base = { placed, byAverage, podium };

  if (placed.length > ONE_COLUMN) {
    const half = Math.ceil(placed.length / 2);
    // The strip holds one line of cards, all of one height.
    const strip = cards.slice(0, 3);
    const extra = HEADING + CARD.match + PAGE.gap;
    const row = Math.min(ROW.max, Math.floor((rest - (half > 16 ? HERO.low : HERO.min) - extra) / half));
    const hero = Math.min(HERO.max, rest - extra - row * half);
    return {
      ...base,
      hero,
      body: rest - hero,
      columns: [placed.slice(0, half), placed.slice(half)],
      row,
      under: strip,
      beside: [],
      taller: { under: 0, beside: 0 },
      strip: true,
    };
  }

  const table = (row: number) => HEADING + placed.length * row;
  const row = Math.min(ROW.max, Math.floor((rest - HERO.min - HEADING) / placed.length));
  // Each card goes where there is more room left, while there is any.
  const pack = (body: number) => {
    const under: Card[] = [];
    const beside: Card[] = [];
    for (const c of cards) {
      const free = { under: body - table(row) - PAGE.gap - stack(under), beside: body - HEADING - stack(beside) };
      const h = cardHeight(c);
      if (free.beside >= h && (free.beside >= free.under || c.kind === "match")) beside.push(c);
      else if (free.under >= h && c.kind !== "match") under.push(c);
      else if (free.beside >= h) beside.push(c);
    }
    return { under, beside };
  };
  // A bigger photo, if nothing has to be left out for it.
  const roomy = pack(rest - HERO.min);
  const count = roomy.under.length + roomy.beside.length;
  let hero: number = HERO.min;
  let best = roomy;
  for (let h: number = HERO.max; h > HERO.min; h -= 10) {
    if (table(row) > rest - h) continue;
    const p = pack(rest - h);
    if (p.under.length + p.beside.length === count) {
      hero = h;
      best = p;
      break;
    }
  }
  // What is still free goes to the cards, or to the rows if the table is alone.
  const body = rest - hero;
  const share = (free: number, n: number) => (n ? Math.max(0, Math.min(STRETCH, Math.floor(free / n))) : 0);
  const { under, beside } = best;
  const taller = {
    under: share(body - table(row) - PAGE.gap - stack(under) + CARD.gap, under.length),
    beside: share(body - HEADING - stack(beside) + CARD.gap, beside.length),
  };
  const rows = under.length ? row : Math.max(row, Math.min(ROW.max + 14, Math.floor((body - HEADING) / placed.length)));
  return { ...base, hero, body, columns: [placed], row: rows, under, beside, taller, strip: false };
}
