import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_CLUB, type Club, type Tournament } from "../src/app/padel/core/types.ts";
import { apply, type Action, type Env } from "../src/app/padel/core/actions.ts";
import { rngFromSeed } from "../src/app/padel/core/schedule.ts";
import { finalPlaces, isScored, winnersOf } from "../src/app/padel/core/standings.ts";
import { groupShapes } from "../src/app/padel/core/groups.ts";
import { CARD, HEADING, PAGE, PODIUM, cardHeight, finale } from "../src/app/padel/share/finale.ts";

/* The end of a tournament: who won, their photo, and the A4 page of it all. */

let n = 0;
const env: Env = { rng: rngFromSeed(7), newId: () => "id" + ++n, now: () => "2026-12-27T20:00:00.000Z" };
const PHOTO = "abcdefghij0123456789";
const run = (c: Club, a: Action): Club => {
  const r = apply(c, a, env);
  assert.ok(r.ok, JSON.stringify([a.type, r]));
  return (r as { club: Club }).club;
};
const fails = (c: Club, a: Action) => {
  const r = apply(c, a, env);
  return r.ok ? null : r.error;
};
const t0 = (c: Club): Tournament => c.tournaments[0];
const id = (c: Club) => t0(c).id;

const make = (players: number, format: string, over: object = {}) =>
  run(EMPTY_CLUB, {
    type: "createTournament",
    name: "Final",
    format,
    scoring: format === "americano" || format === "mexicano" ? { kind: "points", total: 24 } : { kind: "games" },
    courts: 1,
    rounds: 3,
    players: Array.from({ length: players }, (_, i) => "Jogador " + i),
    ...over,
  } as Action);

/** Every match played, the knockout and the mexicano's next rounds included. */
function played(c: Club): Club {
  for (let i = 0; i < 2000; i++) {
    const t = t0(c);
    const m = t.rounds.flatMap((r) => r.matches).find((x) => !isScored(x));
    if (m) {
      const [scoreA, scoreB] = t.scoring.kind === "points" ? [10 + (i % 5), 14 - (i % 5)] : i % 3 ? [6, i % 5] : [4, 6];
      c = run(c, { type: "setScore", tournamentId: t.id, matchId: m.id, scoreA, scoreB } as Action);
    } else if (t.format === "mexicano" && t.rounds.length < t.plannedRounds) c = run(c, { type: "nextRound", tournamentId: t.id });
    else return c;
  }
  throw new Error("never ended");
}
const finished = (c: Club) => run(played(c), { type: "finish", tournamentId: id(c) });

test("the winners' photo: only once it is over, and it can be taken away", () => {
  const open = make(8, "teams");
  const set = (c: Club, photo: string | null) => ({ type: "setWinnersPhoto", tournamentId: id(c), photo }) as Action;
  assert.equal(fails(open, set(open, PHOTO)), "notFinished");
  let c = finished(open);
  for (const bad of ["../../etc/passwd", "short", 5 as unknown as string]) assert.equal(fails(c, set(c, bad)), "badPhoto");
  assert.equal(fails(c, { type: "setWinnersPhoto", tournamentId: "nope", photo: PHOTO }), "notFound");
  c = run(c, set(c, PHOTO));
  assert.equal(t0(c).winnersPhoto, PHOTO);
  // Reopened to put a score right: the photo is still there afterwards.
  c = run(run(c, { type: "reopen", tournamentId: id(c) }), { type: "finish", tournamentId: id(c) });
  assert.equal(t0(c).winnersPhoto, PHOTO);
  assert.ok(!("winnersPhoto" in t0(run(c, set(c, null)))));
});

test("the winners: a pair or one player, and nobody before the end or without a result", () => {
  const pairs = make(8, "teams");
  assert.equal(winnersOf(t0(played(pairs))), null, "still open");
  assert.equal(winnersOf(t0(finished(pairs)))?.length, 2);
  assert.equal(winnersOf(t0(finished(make(8, "americano"))))?.length, 1);
  assert.equal(winnersOf(t0(run(pairs, { type: "finish", tournamentId: id(pairs) }))), null, "closed with nothing played");
});

test("beaten semi-finalists share 3rd, unless they played for it", () => {
  const places = (placement: string) => finalPlaces(t0(finished(make(8, "knockout", { placement })))).placed.map((p) => p.place);
  assert.deepEqual(places("none"), [1, 2, 3, 3]);
  assert.deepEqual(places("third"), [1, 2, 3, 4]);
});

test("the A4 page has everyone once, and nothing runs past the bottom", () => {
  const cases: [string, Club][] = [];
  for (const k of [4, 5, 8, 11, 12, 13, 16, 25, 40]) {
    cases.push([`americano ${k}`, make(k, "americano")]);
    if (k % 4 === 0) cases.push([`mexicano ${k}`, make(k, "mexicano")]);
  }
  for (const k of [4, 6, 8, 16, 24, 26, 40]) cases.push([`teams ${k}`, make(k, "teams")]);
  for (const placement of ["none", "third", "all"]) {
    for (const k of [8, 16]) cases.push([`knockout ${k} ${placement}`, make(k, "knockout", { placement })]);
    for (const pairs of [3, 4, 6, 8, 12, 13, 16, 20]) {
      const shape = groupShapes(pairs)[0];
      if (shape) cases.push([`groups ${pairs} ${placement}`, make(pairs * 2, "groups", { ...shape, placement })]);
    }
  }
  assert.ok(Math.abs(PAGE.height / PAGE.width - Math.SQRT2) < 0.001, "the proportions of A4, upright");
  assert.ok(cases.length > 30);
  for (const [name, c] of cases) {
    const t = t0(finished(c));
    const f = finale(t);
    const shown = f.columns.flat().map((p) => p.line.key);
    assert.deepEqual([...shown].sort(), [...new Set(shown)].sort(), name);
    assert.equal(f.columns.flat().flatMap((p) => p.line.ids).length, t.playerIds.length, name);
    assert.ok(f.row >= 28, `${name}: rows of ${f.row}`);
    assert.ok(f.hero >= 690, `${name}: photo of ${f.hero}`);

    const podium = f.podium.length ? PODIUM + PAGE.gap : 0;
    assert.ok(f.hero + podium + f.body + PAGE.footer <= PAGE.height, name);
    const stack = (cards: typeof f.under, more: number) =>
      cards.reduce((h, k) => h + cardHeight(k) + more, 0) + CARD.gap * Math.max(0, cards.length - 1);
    const table = HEADING + Math.max(...f.columns.map((x) => x.length)) * f.row;
    const under = f.strip ? CARD.match : stack(f.under, f.taller.under);
    assert.ok(table + (f.under.length ? PAGE.gap + under : 0) <= f.body, `${name}: the table and what is under it`);
    assert.ok(HEADING + stack(f.beside, f.taller.beside) <= f.body, `${name}: the cards beside it`);
    // The final itself is never what gets left out.
    if (t.rounds.some((r) => r.ko === 2)) {
      assert.ok(
        [...f.under, ...f.beside].some((k) => k.kind === "match" && k.round.ko === 2 && !k.match.place),
        `${name}: the final`,
      );
    }
  }
});
