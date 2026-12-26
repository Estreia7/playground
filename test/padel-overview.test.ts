import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_CLUB, type Club, type Tournament } from "../src/app/padel/core/types.ts";
import { apply, type Action, type Env } from "../src/app/padel/core/actions.ts";
import { groupShapes } from "../src/app/padel/core/groups.ts";
import { rngFromSeed } from "../src/app/padel/core/schedule.ts";
import { A4, BODY, drawingHeight, gamesHeight, groupsHeight, overview } from "../src/app/padel/share/overview.ts";
import { paginate } from "../src/app/padel/share/paginate.ts";

/* One landscape page with the matches, the groups and the final stage. A page
   can't grow, so what matters is that nothing is ever promised that would not
   fit, and that whatever doesn't fit still goes out as the tall images. */

let n = 0;
const env: Env = { rng: rngFromSeed(5), newId: () => "id" + ++n, now: () => "2026-12-26T20:00:00.000Z" };
const run = (c: Club, a: Action): Club => {
  const r = apply(c, a, env);
  assert.ok(r.ok, JSON.stringify(r));
  return (r as { club: Club }).club;
};
const make = (pairs: number, over: object, format = "groups") =>
  run(EMPTY_CLUB, {
    type: "createTournament",
    name: "Grupos",
    format,
    scoring: { kind: "games" },
    courts: 2,
    rounds: 3,
    players: Array.from({ length: pairs * 2 }, (_, i) => "P" + i),
    ...over,
  } as Action);
const t0 = (c: Club): Tournament => c.tournaments[0];

test("four pairs in one group: a single landscape page from the first day", () => {
  const t = t0(make(4, { groups: 1, qualifiers: 2, placement: "third" }));
  const pages = paginate(t);
  assert.equal(pages.length, 1);
  assert.ok(pages[0].overview);
  assert.deepEqual([pages[0].width, pages[0].height], [A4.width, A4.height]);
  assert.ok(Math.abs(A4.width / A4.height - Math.SQRT2) < 0.001, "the proportions of A4");
});

test("whatever the groups, a page only exists if all of it fits, each match once", () => {
  let some = 0;
  for (let pairs = 3; pairs <= 16; pairs++) {
    for (const shape of groupShapes(pairs)) {
      for (const courts of [1, 3]) {
        for (const placement of ["none", "third", "all"]) {
          const r = apply(
            EMPTY_CLUB,
            { type: "createTournament", name: "", format: "groups", scoring: { kind: "games" }, courts, rounds: 0, players: Array.from({ length: pairs * 2 }, (_, i) => "P" + i), ...shape, placement } as Action,
            env,
          );
          if (!r.ok) continue;
          const t = t0(r.club);
          const o = overview(t);
          if (!o) {
            assert.ok(paginate(t).every((p) => !p.overview));
            continue;
          }
          some++;
          for (const c of o.columns) assert.ok(gamesHeight(c, o.games) <= BODY);
          assert.ok(groupsHeight(t, o.groups) + o.side.legend + drawingHeight(t, o.bracket) <= BODY);
          const drawn = o.columns.flat().flatMap((x) => x.matches.map((m) => m.id));
          const all = t.rounds.filter((x) => !x.ko).flatMap((x) => x.matches.map((m) => m.id));
          assert.deepEqual([...drawn].sort(), [...all].sort());
        }
      }
    }
  }
  assert.ok(some > 50, `only ${some} fitted`);
});

test("the page stays one page as the scores come in and the final is drawn", () => {
  let c = make(6, { groups: 2, qualifiers: 2, placement: "third" });
  for (;;) {
    const pages = paginate(t0(c));
    assert.equal(pages.length, 1);
    assert.ok(pages[0].overview);
    assert.ok(pages[0].overview.columns.flat().every((r) => !r.ko), "the final stage is in the drawing, not the list");
    const m = t0(c).rounds.flatMap((r) => r.matches).find((x) => x.scoreA === null);
    if (!m) break;
    c = run(c, { type: "setScore", tournamentId: t0(c).id, matchId: m.id, scoreA: 6, scoreB: 3 } as Action);
  }
  assert.ok(t0(c).rounds.some((r) => r.ko === 2));
});

test("the other formats keep their images", () => {
  for (const [format, pairs] of [["americano", 4], ["teams", 4], ["knockout", 4]] as const) {
    const t = t0(make(pairs, format === "knockout" ? { placement: "third" } : {}, format));
    assert.equal(overview(t), null);
    assert.ok(paginate(t).every((p) => p.width === 1080));
  }
});
