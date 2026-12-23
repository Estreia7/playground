import { apply, type Action, type Env } from "./actions.ts";
import { defaultShape, gameOptions, type GroupShape } from "./groups.ts";
import { EMPTY_CLUB, isPairFormat, type Club, type Format, type GroupGames, type Placement, type Tournament } from "./types.ts";

/* A made-up tournament, played to the end, to show how a format works. It is
   drawn and scored by the same code as the real ones, so the picture can't
   say one thing and the tournament do another. */

export interface Setup {
  pairs: number;
  shape: GroupShape;
  games: GroupGames;
  placement: Placement;
}

/** The fewest pairs that still show it: no group bigger than it has to be. */
function examplePairs({ pairs, shape, games }: Setup): { pairs: number; games: GroupGames } {
  const real = Math.floor(pairs / shape.groups);
  let each = Math.min(real, Math.max(3, shape.qualifiers + 1));
  const fits = () => gameOptions(each * shape.groups, shape.groups).includes(games);
  while (typeof games === "number" && each < real && !fits()) each++;
  return { pairs: each * shape.groups, games: fits() ? games : "all" };
}

export function exampleOf(format: Format, setup?: Setup): Tournament {
  let n = 0;
  // Always the last one, so nothing is shuffled: A and B start in group A.
  const env: Env = { rng: () => 0.9999, newId: () => String(++n), now: () => "2026-01-01T12:00:00.000Z" };
  const s = setup ?? { pairs: 6, shape: defaultShape(6)!, games: "all" as const, placement: "third" as const };
  const small = examplePairs(s);
  const players = format === "groups" ? small.pairs * 2 : 8;
  let club: Club = EMPTY_CLUB;
  const run = (a: Action) => {
    const r = apply(club, a, env);
    if (!r.ok) throw new Error(`example: ${r.error}`);
    club = r.club;
  };
  run({
    type: "createTournament",
    name: "",
    format,
    scoring: isPairFormat(format) ? { kind: "games" } : { kind: "points", total: 24 },
    courts: Math.floor(players / 4),
    rounds: 2,
    players: Array.from({ length: players }, (_, i) => String(i)),
    ...(format === "groups" && { ...s.shape, groupGames: small.games, placement: s.placement }),
    ...(format === "knockout" && { placement: "all" as const }),
  });

  const now = () => club.tournaments[0];
  const order = new Map(now().playerIds.map((id, i) => [id, i]));
  // Neither the first nor the last named wins everything.
  const strength = (side: readonly string[]) => side.reduce((sum, id) => sum + ((order.get(id)! * 5 + 3) % 11), 0) * 100 - order.get(side[0])!;
  const score = () => {
    for (;;) {
      const m = now()
        .rounds.flatMap((r) => r.matches)
        .find((x) => x.scoreA === null);
      if (!m) return;
      const gap = (order.get(m.a[0])! + order.get(m.b[1])!) % 5;
      const [win, lose] = isPairFormat(format) ? [6, gap] : [13 + gap, 11 - gap];
      const a = strength(m.a) > strength(m.b);
      run({ type: "setScore", tournamentId: now().id, matchId: m.id, scoreA: a ? win : lose, scoreB: a ? lose : win });
    }
  };
  score();
  if (format === "mexicano") {
    run({ type: "nextRound", tournamentId: now().id });
    score();
  }
  return now();
}
