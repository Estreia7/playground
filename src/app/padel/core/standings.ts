import { isKnockoutFormat, isPairFormat, type Club, type Match, type Pair, type Tournament } from "./types.ts";

/* Standings for one tournament, and the club ranking built from all of them.

   Individual formats (Americano, Mexicano) rank by points won — each player
   collects what their side scored — then wins, then difference. When the
   field doesn't divide evenly some players get one match fewer; in that case
   the table ranks by points per match instead, and says so, because a total
   would reward whoever happened to sit out least.

   Fixed teams rank by wins, then difference, then points won.

   The club ranking gives each finished tournament's field points by finishing
   place: with N players, 1st earns N, 2nd N-1 … last 1. Bigger tournaments
   are worth more, and turning up always earns something. In a pairs
   tournament (fixed teams, or groups) both partners take their team's place
   (team 1 = places 1–2). */

export interface Line {
  /** Player id, or "id|id" for a fixed team. */
  key: string;
  ids: string[];
  played: number;
  won: number;
  drawn: number;
  lost: number;
  pointsFor: number;
  pointsAgainst: number;
}

export interface Standings {
  lines: Line[];
  /** True when players have played different numbers of matches and the
      table is ranked by average instead of total. */
  byAverage: boolean;
}

export const isScored = (m: Match) => m.scoreA !== null && m.scoreB !== null;

/** Somebody has a result, so the draw can no longer be thrown away. */
export const hasScores = (t: Tournament) => t.rounds.some((r) => r.matches.some((x) => x.scoreA !== null || x.scoreB !== null));

const teamKey = (p: Pair) => p[0] + "|" + p[1];

function emptyLine(key: string, ids: string[]): Line {
  return { key, ids, played: 0, won: 0, drawn: 0, lost: 0, pointsFor: 0, pointsAgainst: 0 };
}

function record(line: Line, forPts: number, againstPts: number) {
  line.played++;
  line.pointsFor += forPts;
  line.pointsAgainst += againstPts;
  if (forPts > againstPts) line.won++;
  else if (forPts < againstPts) line.lost++;
  else line.drawn++;
}

export const diff = (l: Line) => l.pointsFor - l.pointsAgainst;
export const average = (l: Line) => (l.played ? l.pointsFor / l.played : 0);

export function standings(t: Tournament, nameOf: (id: string) => string = (id) => id): Standings {
  if (isKnockoutFormat(t.format)) return { lines: knockoutOrder(t), byAverage: false };
  const lines = new Map<string, Line>();

  if (t.format === "teams") {
    for (const team of t.teams ?? []) lines.set(teamKey(team), emptyLine(teamKey(team), [...team]));
  } else {
    for (const id of t.playerIds) lines.set(id, emptyLine(id, [id]));
  }

  for (const r of t.rounds) {
    for (const m of r.matches) {
      if (!isScored(m)) continue;
      const a = m.scoreA as number;
      const b = m.scoreB as number;
      if (t.format === "teams") {
        const la = lines.get(teamKey(m.a));
        const lb = lines.get(teamKey(m.b));
        if (la) record(la, a, b);
        if (lb) record(lb, b, a);
      } else {
        for (const id of m.a) {
          const l = lines.get(id);
          if (l) record(l, a, b);
        }
        for (const id of m.b) {
          const l = lines.get(id);
          if (l) record(l, b, a);
        }
      }
    }
  }

  const all = [...lines.values()];
  const byAverage = t.format !== "teams" && new Set(all.map((l) => l.played)).size > 1;
  const name = (l: Line) => l.ids.map(nameOf).join(" / ");

  all.sort((x, y) => {
    if (t.format === "teams") {
      return y.won - x.won || diff(y) - diff(x) || y.pointsFor - x.pointsFor || name(x).localeCompare(name(y));
    }
    const px = byAverage ? average(x) : x.pointsFor;
    const py = byAverage ? average(y) : y.pointsFor;
    return py - px || y.won - x.won || diff(y) - diff(x) || name(x).localeCompare(name(y));
  });

  return { lines: all, byAverage };
}

/* ── groups + knockout ─────────────────────────────────────── */

/** Which side won, or null for a draw or a match not played yet. */
export function winnerOf(m: Match): "a" | "b" | null {
  if (!isScored(m) || m.scoreA === m.scoreB) return null;
  return (m.scoreA as number) > (m.scoreB as number) ? "a" : "b";
}

/** One group's table: wins, then difference, then points won, then the match
    between the two, then the order of the draw. Names never decide a place —
    the server seeds the knockout from this same table, and it has no names. */
export function groupTable(t: Tournament, g: number): Line[] {
  const teams = t.groups?.[g] ?? [];
  const lines = new Map(teams.map((p) => [teamKey(p), emptyLine(teamKey(p), [...p])]));
  const matches = t.rounds.filter((r) => !r.ko).flatMap((r) => r.matches.filter((m) => m.group === g));
  for (const m of matches) {
    if (!isScored(m)) continue;
    const la = lines.get(teamKey(m.a));
    const lb = lines.get(teamKey(m.b));
    if (la) record(la, m.scoreA as number, m.scoreB as number);
    if (lb) record(lb, m.scoreB as number, m.scoreA as number);
  }
  const drawOrder = new Map(teams.map((p, i) => [teamKey(p), i]));
  const headToHead = (x: Line, y: Line) => {
    // They may have met twice, so it is whoever won more of them.
    let ahead = 0;
    for (const m of matches) {
      const [a, b] = [teamKey(m.a), teamKey(m.b)];
      if (!(a === x.key && b === y.key) && !(a === y.key && b === x.key)) continue;
      const w = winnerOf(m);
      if (w) ahead += (w === "a" ? a : b) === x.key ? 1 : -1;
    }
    return -ahead;
  };
  return [...lines.values()].sort(
    (x, y) =>
      y.won - x.won ||
      diff(y) - diff(x) ||
      y.pointsFor - x.pointsFor ||
      headToHead(x, y) ||
      (drawOrder.get(x.key) ?? 0) - (drawOrder.get(y.key) ?? 0),
  );
}

/** Orders pairs from different groups, best first: wins, difference and points
    won, each per match, since one group may have played more than another. */
export function bestRecord(x: Line, y: Line): number {
  const per = (n: number, l: Line) => (l.played ? n / l.played : 0);
  return per(y.won, y) - per(x.won, x) || per(diff(y), y) - per(diff(x), x) || average(y) - average(x);
}

/** The best place each pair can say it has from its last knockout match. */
function knockoutPlaces(t: Tournament): Map<string, number> {
  const best = new Map<string, number>();
  for (const r of t.rounds) {
    if (!r.ko) continue;
    for (const m of r.matches) {
      const w = winnerOf(m);
      const place = m.place ?? 1;
      best.set(teamKey(m.a), w === "b" ? place + r.ko / 2 : place);
      best.set(teamKey(m.b), w === "a" ? place + r.ko / 2 : place);
    }
  }
  return best;
}

/** Final order of a tournament that ends in a knockout. Every knockout match
    is for a range of places: the winner keeps the better half, the loser drops
    to the other, so the final gives 1st and 2nd, a third-place match 3rd and
    4th, and beaten semi-finalists who play no more share 3rd. Then come the
    pairs that stayed in the groups. Those level are split by their group place
    and then by their record. The lines carry every match, knockout included. */
function knockoutOrder(t: Tournament): Line[] {
  const totals = new Map((t.teams ?? []).map((p) => [teamKey(p), emptyLine(teamKey(p), [...p])]));
  const best = knockoutPlaces(t);
  const bestOf = (k: string) => best.get(k) ?? 999;
  for (const r of t.rounds) {
    for (const m of r.matches) {
      if (!isScored(m)) continue;
      const la = totals.get(teamKey(m.a));
      const lb = totals.get(teamKey(m.b));
      if (la) record(la, m.scoreA as number, m.scoreB as number);
      if (lb) record(lb, m.scoreB as number, m.scoreA as number);
    }
  }
  const place = new Map<string, number>();
  const groupLine = new Map<string, Line>();
  (t.groups ?? []).forEach((_, g) =>
    groupTable(t, g).forEach((l, i) => {
      place.set(l.key, i);
      groupLine.set(l.key, l);
    }),
  );
  const gl = (l: Line) => groupLine.get(l.key) ?? l;
  return [...totals.values()].sort(
    (x, y) =>
      bestOf(x.key) - bestOf(y.key) ||
      (place.get(x.key) ?? 0) - (place.get(y.key) ?? 0) ||
      gl(y).won - gl(x).won ||
      diff(gl(y)) - diff(gl(x)) ||
      gl(y).pointsFor - gl(x).pointsFor,
  );
}

export interface Placed {
  place: number;
  line: Line;
}

/** The final table with the place each one takes. Pairs beaten in the same
    round, with no match between them to settle it, share theirs: two beaten
    semi-finalists are both 3rd. */
export function finalPlaces(t: Tournament, nameOf?: (id: string) => string): { placed: Placed[]; byAverage: boolean } {
  const { lines, byAverage } = standings(t, nameOf);
  const best = isKnockoutFormat(t.format) ? knockoutPlaces(t) : new Map<string, number>();
  const placed: Placed[] = [];
  lines.forEach((line, i) => {
    const b = best.get(line.key);
    const level = i > 0 && b !== undefined && b > 1 && b === best.get(lines[i - 1].key);
    placed.push({ place: level ? placed[i - 1].place : i + 1, line });
  });
  return { placed, byAverage };
}

/** Who won a finished tournament: a player or a pair. Null while it is being
    played, or if it was closed without a single result. */
export function winnersOf(t: Tournament): string[] | null {
  if (t.status !== "finished" || !hasScores(t)) return null;
  return standings(t).lines[0]?.ids ?? null;
}

/** Rounds whose every match has a score. */
export function roundComplete(t: Tournament, n: number): boolean {
  const r = t.rounds.find((x) => x.n === n);
  return !!r && r.matches.every(isScored);
}

export function progress(t: Tournament): { scored: number; total: number } {
  let scored = 0;
  let total = 0;
  for (const r of t.rounds) {
    for (const m of r.matches) {
      total++;
      if (isScored(m)) scored++;
    }
  }
  return { scored, total };
}

/* ── club ranking ──────────────────────────────────────────── */

export interface RankingLine {
  playerId: string;
  points: number;
  tournaments: number;
  titles: number;
  podiums: number;
  won: number;
  lost: number;
  drawn: number;
  /** Place in each finished tournament played, newest first. */
  form: number[];
}

/** Finishing place for every player in a tournament (1 = winner). */
export function placings(t: Tournament): Map<string, number> {
  const out = new Map<string, number>();
  const { lines } = standings(t);
  lines.forEach((line, i) => {
    // A fixed team finishing 1st holds places 1 and 2 between its players.
    const place = isPairFormat(t.format) ? i * 2 + 1 : i + 1;
    for (const id of line.ids) out.set(id, place);
  });
  return out;
}

export function clubRanking(club: Club): RankingLine[] {
  const lines = new Map<string, RankingLine>();
  const line = (id: string) => {
    let l = lines.get(id);
    if (!l) {
      l = { playerId: id, points: 0, tournaments: 0, titles: 0, podiums: 0, won: 0, lost: 0, drawn: 0, form: [] };
      lines.set(id, l);
    }
    return l;
  };

  const finished = club.tournaments
    .filter((t) => t.status === "finished")
    .sort((a, b) => (b.finishedAt ?? b.createdAt).localeCompare(a.finishedAt ?? a.createdAt));

  for (const t of finished) {
    const field = t.playerIds.length;
    const places = placings(t);
    for (const [id, place] of places) {
      const l = line(id);
      l.tournaments++;
      l.points += Math.max(1, field - place + 1);
      if (place === 1) l.titles++;
      if (place <= (isPairFormat(t.format) ? 5 : 3)) l.podiums++;
      l.form.push(isPairFormat(t.format) ? Math.ceil(place / 2) : place);
    }
    for (const r of t.rounds) {
      for (const m of r.matches) {
        if (!isScored(m)) continue;
        const a = m.scoreA as number;
        const b = m.scoreB as number;
        for (const id of m.a) {
          const l = line(id);
          if (a > b) l.won++;
          else if (a < b) l.lost++;
          else l.drawn++;
        }
        for (const id of m.b) {
          const l = line(id);
          if (b > a) l.won++;
          else if (b < a) l.lost++;
          else l.drawn++;
        }
      }
    }
  }

  return [...lines.values()].sort(
    (x, y) => y.points - x.points || y.titles - x.titles || winRate(y) - winRate(x) || y.tournaments - x.tournaments,
  );
}

export function winRate(l: { won: number; lost: number; drawn: number }): number {
  const n = l.won + l.lost + l.drawn;
  return n ? l.won / n : 0;
}
