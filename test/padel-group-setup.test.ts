import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_CLUB, type Club, type Placement, type Tournament } from "../src/app/padel/core/types.ts";
import { apply, type Action, type Env } from "../src/app/padel/core/actions.ts";
import { rngFromSeed, groupStageRounds } from "../src/app/padel/core/schedule.ts";
import { standings } from "../src/app/padel/core/standings.ts";
import { gameOptions, goingThrough, groupShapes, groupSizes, throughTo } from "../src/app/padel/core/groups.ts";
import { bracket, placementSlots, undrawn } from "../src/app/padel/core/live.ts";
import { exampleOf } from "../src/app/padel/core/example.ts";
import { placementOptions, ruleRows } from "../src/app/padel/core/rules.ts";

const env = (seed = 1): Env => {
  let n = 0;
  return { rng: rngFromSeed(seed), newId: () => `s${seed}id${++n}`, now: () => "2026-12-23T20:00:00.000Z" };
};
const names = (n: number) => Array.from({ length: n }, (_, i) => "P" + (i + 1));
function ok(r: ReturnType<typeof apply>): Club {
  assert.ok(r.ok, JSON.stringify(r));
  return (r as { club: Club }).club;
}
const make = (pairs: number, over: Partial<Extract<Action, { type: "createTournament" }>>, e = env()) =>
  apply(
    EMPTY_CLUB,
    { type: "createTournament", name: "", format: "groups", scoring: { kind: "games" }, courts: 1, rounds: 0, players: names(pairs * 2), ...over },
    e,
  );

/** Scores every match of the given stage, in no particular order of strength. */
function play(club: Club, ko: boolean, e: Env): Club {
  let c = club;
  for (;;) {
    const t = c.tournaments[0];
    const m = t.rounds
      .filter((r) => !!r.ko === ko)
      .flatMap((r) => r.matches)
      .find((x) => x.scoreA === null);
    if (!m) return c;
    const a = Math.floor(e.rng() * 7);
    c = ok(apply(c, { type: "setScore", tournamentId: t.id, matchId: m.id, scoreA: a, scoreB: a === 6 ? 3 : 6 }, e));
  }
}
const slots = (t: Tournament) => [...bracket(t).flat(), ...placementSlots(t)];

test("every setup on offer plays through, and what is shown is what is drawn", () => {
  let tried = 0;
  for (let pairs = 3; pairs <= 20; pairs++) {
    for (const shape of groupShapes(pairs)) {
      const first = throughTo(shape);
      const options = placementOptions(first, pairs);
      for (const placement of options.length ? options : (["none"] as Placement[])) {
        const e = env(pairs * 100 + tried++);
        let club = ok(make(pairs, { ...shape, placement }, e));
        const label = JSON.stringify([pairs, shape, placement]);
        assert.equal(club.tournaments[0].plannedRounds, club.tournaments[0].rounds.length + Math.log2(first), label);
        // One group match short, then the last: the seeds become the matches.
        club = play(club, false, e);
        const drawn = club.tournaments[0];
        const cleared = structuredClone(drawn);
        cleared.rounds = cleared.rounds.filter((r) => !r.ko);
        const opened = slots(drawn).filter((s) => s.match);
        assert.deepEqual(
          slots(cleared)
            .filter((s) => s.seeds)
            .map((s) => s.seeds!.map((x) => x.holder)),
          opened.map((s) => [s.match!.a, s.match!.b]),
          label,
        );
        assert.equal(slots(cleared).length, slots(drawn).length);

        club = play(club, true, e);
        const t = club.tournaments[0];
        assert.equal(undrawn(t), 0, label);
        assert.deepEqual(
          slots(t)
            .map((s) => s.match!.id)
            .sort(),
          t.rounds
            .filter((r) => r.ko)
            .flatMap((r) => r.matches.map((m) => m.id))
            .sort(),
          label,
        );
        assert.equal(new Set(standings(t).lines.map((l) => l.key)).size, pairs);
        for (const r of t.rounds) {
          const on = r.matches.flatMap((m) => [...m.a, ...m.b]);
          assert.equal(new Set(on).size, on.length, label);
        }
      }
    }
  }
  assert.ok(tried > 100, String(tried));
});

test("everybody gets the group matches asked for, no opponent more than their share", () => {
  for (let pairs = 3; pairs <= 20; pairs++) {
    for (const groups of new Set(groupShapes(pairs).map((s) => s.groups))) {
      const shape = groupShapes(pairs).find((s) => s.groups === groups)!;
      for (const groupGames of gameOptions(pairs, groups)) {
        for (const courts of [1, Math.max(1, Math.floor(pairs / 2))]) {
          const t = ok(make(pairs, { ...shape, groupGames, courts })).tournaments[0];
          const label = JSON.stringify([pairs, groups, groupGames, courts]);
          assert.equal(t.rounds.length, groupStageRounds(groupSizes(pairs, groups), courts, groupGames), label);
          const met = new Map<string, number>();
          const played = new Map<string, number>();
          for (const m of t.rounds.flatMap((r) => r.matches)) {
            const k = [m.a[0], m.b[0]].sort().join();
            met.set(k, (met.get(k) ?? 0) + 1);
            for (const p of [m.a[0], m.b[0]]) played.set(p, (played.get(p) ?? 0) + 1);
          }
          for (const g of t.groups!)
            for (const p of g)
              assert.equal(played.get(p[0]), groupGames === "all" ? g.length - 1 : groupGames === "twice" ? (g.length - 1) * 2 : groupGames, label);
          assert.ok(
            [...met.values()].every((n) => n === (groupGames === "twice" ? 2 : 1)),
            label,
          );
          for (const r of t.rounds) {
            const on = r.matches.flatMap((m) => [...m.a, ...m.b]);
            assert.equal(new Set(on).size, on.length, label);
          }
        }
      }
    }
  }
});

test("three groups: the winners and the best second play the semi-finals, not against their own group", () => {
  for (let seed = 1; seed < 40; seed++) {
    const e = env(seed);
    const t = play(ok(make(10, { groups: 3, qualifiers: 1, wildcards: 1 }, e)), false, e).tournaments[0];
    const of = (p: readonly string[]) => t.groups!.findIndex((g) => g.some((x) => x[0] === p[0]));
    const semis = t.rounds.find((r) => r.ko === 4)!.matches;
    assert.equal(semis.length, 2);
    assert.ok(semis.every((m) => of(m.a) !== of(m.b)));
    assert.equal(new Set(semis.flatMap((m) => [of(m.a), of(m.b)])).size, 3);
  }
});

test("two groups straight to the finals: firsts for 1st, seconds for 3rd, thirds for 5th", () => {
  const e = env();
  let club = play(ok(make(6, { groups: 2, qualifiers: 1, placement: "all" }, e)), false, e);
  assert.deepEqual(
    club.tournaments[0].rounds.at(-1)!.matches.map((m) => m.place ?? 1),
    [1, 3, 5],
  );
  club = play(club, true, e);
  const t = club.tournaments[0];
  const lines = standings(t).lines.map((l) => l.key);
  t.rounds.at(-1)!.matches.forEach((m, i) => {
    const [w, l] = m.scoreA! > m.scoreB! ? [m.a, m.b] : [m.b, m.a];
    assert.deepEqual(lines.slice(i * 2, i * 2 + 2), [w.join("|"), l.join("|")]);
  });
  const old = ok(make(6, { groups: 2, qualifiers: 1 }));
  assert.equal(slots(old.tournaments[0]).length, 1, "without the choice, only the final");
});

test("setups that don't work are refused, and leave nothing behind in another format", () => {
  const bad = { ok: false, error: "badGroups" };
  assert.deepEqual(make(10, { groups: 3, qualifiers: 1 }), bad);
  assert.deepEqual(make(10, { groups: 2, qualifiers: 2, wildcards: 1 }), bad);
  assert.deepEqual(make(10, { groups: 2, qualifiers: 2, groupGames: 3 }), bad);
  assert.deepEqual(make(10, { groups: 2.5, qualifiers: 2 }), bad);

  const e = env();
  let club = ok(make(10, { groups: 3, qualifiers: 1, wildcards: 1, groupGames: 2, placement: "third", confirm: true }, e));
  const id = club.tournaments[0].id;
  assert.deepEqual(
    ruleRows(club.tournaments[0])
      .filter((r) => r.label === "games" || r.label === "through")
      .map((r) => r.value),
    ["games.n", "through.one.best"],
  );
  club = ok(apply(club, { type: "drawNow", tournamentId: id }, e));
  assert.deepEqual(apply(club, { type: "changeFormat", tournamentId: id, format: "groups" }, e), { ok: false, error: "badRequest" });
  club = ok(
    apply(club, { type: "changeFormat", tournamentId: id, format: "groups", groups: 2, qualifiers: 2, groupGames: "twice", placement: "none" }, e),
  );
  let t = club.tournaments[0];
  assert.deepEqual(
    [t.groupCount, t.groups!.length, t.wildcards, t.groupGames, t.draws, t.changes!.at(-1)!.field],
    [2, 2, undefined, "twice", 2, "rules"],
  );
  club = ok(apply(club, { type: "changeFormat", tournamentId: id, format: "teams" }, e));
  t = club.tournaments[0];
  for (const k of ["groupCount", "qualifiers", "wildcards", "groupGames", "groups", "placement"]) assert.ok(!(k in t), k);
});

test("the help shows a finished example of exactly what was picked", () => {
  for (const f of ["americano", "mexicano", "teams", "groups", "knockout"] as const) {
    assert.ok(
      exampleOf(f).rounds.every((r) => r.matches.every((m) => m.scoreA !== null)),
      f,
    );
  }
  for (let pairs = 3; pairs <= 20; pairs++)
    for (const shape of groupShapes(pairs))
      for (const games of gameOptions(pairs, shape.groups))
        for (const placement of ["none", "third", "all"] as const) {
          const t = exampleOf("groups", { pairs, shape, games, placement });
          assert.equal(t.groups!.length, shape.groups);
          assert.equal(bracket(t).length, Math.log2(throughTo(shape)));
          assert.ok(slots(t).every((s) => s.match && s.match.scoreA !== null));
          // Two matches each in a group of three is once against everybody.
          const played = t.rounds
            .filter((r) => !r.ko)
            .flatMap((r) => r.matches)
            .filter((m) => m.a[0] === t.playerIds[0] || m.b[0] === t.playerIds[0]).length;
          const each = t.groups![0].length - 1;
          assert.equal(played, games === "all" ? each : games === "twice" ? each * 2 : games, JSON.stringify([pairs, shape, games]));
        }
});

test("nobody holds a place until their group has a result", () => {
  const e = env();
  let club = ok(make(9, { groups: 3, qualifiers: 1, wildcards: 1, placement: "none" }, e));
  const held = () => slots(club.tournaments[0]).flatMap((s) => s.seeds ?? []).filter((s) => s.holder);
  const score = (g: number) => {
    const t = club.tournaments[0];
    const m = t.rounds.flatMap((r) => r.matches).find((x) => x.group === g)!;
    club = ok(apply(club, { type: "setScore", tournamentId: t.id, matchId: m.id, scoreA: 6, scoreB: 2 }, e));
  };
  assert.deepEqual([held().length, goingThrough(club.tournaments[0]).size], [0, 0]);
  score(1);
  assert.deepEqual([held().map((s) => s.group), goingThrough(club.tournaments[0]).size], [[1], 1]);
  // The best second compares the groups, so it waits for all of them.
  score(0);
  assert.equal(held().length, 2);
  score(2);
  assert.deepEqual([held().length, goingThrough(club.tournaments[0]).size], [4, 4]);
});
