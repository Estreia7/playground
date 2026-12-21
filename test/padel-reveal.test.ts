import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_CLUB, type Format } from "../src/app/padel/core/types.ts";
import { apply, type Env } from "../src/app/padel/core/actions.ts";
import { rngFromSeed } from "../src/app/padel/core/schedule.ts";
import { buildReveal, FLIGHT_MS, schedule } from "../src/app/padel/c/reveal.ts";

const env: Env = (() => {
  let n = 0;
  return { rng: rngFromSeed(3), newId: () => "id" + ++n, now: () => "2026-12-21T20:00:00.000Z" };
})();

function draw(format: Format, players: number, over: object = {}) {
  const r = apply(
    EMPTY_CLUB,
    {
      type: "createTournament",
      name: "Natal",
      format,
      scoring: { kind: "points", total: 24 },
      courts: Math.floor(players / 4),
      rounds: 3,
      players: Array.from({ length: players }, (_, i) => "Jogador " + (i + 1)),
      ...over,
    },
    env,
  );
  assert.ok(r.ok, JSON.stringify(r));
  if (!r.ok) throw new Error();
  return r.club.tournaments[0];
}

const cases = [
  ["americano", 4, {}],
  ["americano", 5, {}],
  ["mexicano", 9, {}],
  ["americano", 40, {}],
  ["teams", 10, {}],
  ["groups", 16, { groups: 2, qualifiers: 2 }],
] as const;

for (const [format, players, over] of cases) {
  test(`the ceremony deals every player exactly once: ${format}, ${players}`, () => {
    const t = draw(format, players, over);
    for (const me of t.playerIds) {
      const r = buildReveal(t, me);
      assert.deepEqual(r.steps.flatMap((s) => s.ids).sort(), [...t.playerIds].sort());
      assert.equal(r.steps.filter((s) => s.mine).length, 1);
      for (const s of r.steps) assert.deepEqual(r.boards[s.board].slots[s.slot], s.ids);
      if (r.opening) {
        assert.equal(r.opening.us[0], me);
        assert.equal(r.opening.us.length + r.opening.them.length, 4);
        assert.ok(!r.opening.them.includes(me));
      }
      assert.equal(r.resting, t.rounds[0].byes.includes(me));
    }
  });
}

test("groups are dealt one pair to each group in turn", () => {
  const t = draw("groups", 16, { groups: 2, qualifiers: 2 });
  assert.deepEqual(buildReveal(t, t.playerIds[0]).steps.slice(0, 4).map((s) => s.board), [0, 1, 0, 1]);
});

test("the biggest draw still ends in about seven seconds", () => {
  const t = draw("americano", 40);
  assert.ok(schedule(buildReveal(t, t.playerIds[0]).steps).total <= 7000 + FLIGHT_MS);
});

test("the organiser watches the same draw, with no ball or match of their own", () => {
  for (const [format, players, over] of cases) {
    const t = draw(format, players, over);
    const r = buildReveal(t, null);
    assert.deepEqual(r.boards, buildReveal(t, t.playerIds[0]).boards);
    assert.ok(r.steps.every((s) => !s.mine));
    assert.equal(r.opening, null);
    assert.equal(r.resting, false);
  }
});
