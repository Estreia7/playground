import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_CLUB, type Club, type Placement, type Tournament } from "../src/app/padel/core/types.ts";
import { apply, type Action, type Env } from "../src/app/padel/core/actions.ts";
import { rngFromSeed } from "../src/app/padel/core/schedule.ts";
import { placings, standings } from "../src/app/padel/core/standings.ts";
import { koPlaces, nextKnockout } from "../src/app/padel/core/groups.ts";
import { bracket, champions, feeders, placementSlots, undrawn } from "../src/app/padel/core/live.ts";
import { defaultPlay, ruleRows, rulesOf, validRules } from "../src/app/padel/core/rules.ts";
import { paginate } from "../src/app/padel/share/paginate.ts";
import { buildReveal } from "../src/app/padel/c/reveal.ts";

let n = 0;
const e: Env = { rng: rngFromSeed(3), newId: () => "id" + ++n, now: () => `2026-12-22T20:00:${String(++n % 60).padStart(2, "0")}.000Z` };
const ok = (r: ReturnType<typeof apply>): Club => {
  assert.ok(r.ok, JSON.stringify(r));
  return (r as { club: Club }).club;
};
const run = (c: Club, a: Action) => ok(apply(c, a, e));
const make = (pairs: number, over: object = {}) =>
  apply(
    EMPTY_CLUB,
    {
      type: "createTournament",
      name: "",
      format: "knockout",
      ...defaultPlay("knockout"),
      placement: "third",
      courts: 2,
      rounds: 0,
      players: Array.from({ length: pairs * 2 }, (_, i) => "P" + i),
      ...over,
    } as Action,
    e,
  );
const t0 = (c: Club): Tournament => c.tournaments[0];
const score = (c: Club, matchId: string, scoreA: number | null, scoreB: number | null) => run(c, { type: "setScore", tournamentId: t0(c).id, matchId, scoreA, scoreB });
const key = (p: readonly string[]) => p.join();

/** Plays everything there is to play, side A winning. */
function playOut(c: Club): Club {
  for (;;) {
    const m = t0(c).rounds.flatMap((r) => r.matches).find((x) => x.scoreA === null);
    if (!m) return c;
    c = score(c, m.id, 6, 3);
  }
}

test("four pairs on two courts: two rounds, everyone plays both", () => {
  let c = ok(make(4));
  let t = t0(c);
  assert.equal(t.rounds.length, 1);
  assert.deepEqual(t.rounds[0].matches.map((m) => m.court), [1, 2]);
  assert.equal(t.plannedRounds, 2);
  assert.equal(nextKnockout(t), 2);
  assert.equal(undrawn(t), 2);
  const [s1, s2] = t.rounds[0].matches;
  c = score(c, s1.id, 6, 3);
  assert.equal(t0(c).rounds.length, 1);
  c = score(c, s2.id, 4, 6);
  t = t0(c);
  const [final, third] = t.rounds[1].matches;
  assert.deepEqual([final.a, final.b, final.place, final.court], [s1.a, s2.b, undefined, 1]);
  assert.deepEqual([third.a, third.b, third.place, third.court], [s1.b, s2.a, 3, 2]);
  c = score(c, third.id, 6, 0);
  assert.equal(champions(t0(c)), null);
  c = score(c, final.id, 2, 6);
  t = t0(c);
  assert.deepEqual(champions(t), s2.b);
  assert.deepEqual(standings(t).lines.map((l) => l.key), [s2.b, s1.a, s1.b, s2.a].map((p) => p.join("|")));
  assert.equal(placings(t).get(s1.b[0]), 5);
  assert.equal(nextKnockout(t), null);
});

test("correcting a semi-final redraws what isn't played; clearing it keeps the draw", () => {
  let c = ok(make(4));
  const [s1, s2] = t0(c).rounds[0].matches;
  c = score(score(c, s1.id, 6, 3), s2.id, 6, 3);
  const ids = t0(c).rounds[1].matches.map((m) => m.id);
  c = score(c, s1.id, 3, 6);
  const [final, third] = t0(c).rounds[1].matches;
  assert.deepEqual([final.a, third.a], [s1.b, s1.a]);
  assert.deepEqual([final.id, third.id], ids);
  c = score(score(c, s1.id, null, null), s2.id, null, null);
  assert.equal(t0(c).rounds.length, 1);
  assert.deepEqual(t0(c).rounds[0].matches.map((m) => key(m.a)), [s1, s2].map((m) => key(m.a)));
});

test("eight pairs: the three ways to treat the losers", () => {
  const count: Record<Placement, number> = { none: 7, third: 8, all: 12 };
  for (const placement of ["none", "third", "all"] as const) {
    const start = t0(ok(make(8, { placement, courts: 4 })));
    assert.equal(start.rounds[0].matches.length + undrawn(start), count[placement]);
    const t = t0(playOut(ok(make(8, { placement, courts: 4 }))));
    const all = t.rounds.flatMap((r) => r.matches);
    assert.equal(all.length, count[placement]);
    assert.equal(undrawn(t), 0);
    const played = t.teams!.map((p) => all.filter((m) => key(m.a) === key(p) || key(m.b) === key(p)).length);
    if (placement === "all") assert.ok(played.every((x) => x === 3));
    const lines = standings(t).lines;
    assert.equal(new Set(lines.map((l) => l.key)).size, 8);
    assert.equal(lines[0].key, champions(t)!.join("|"));
    const by = (place?: number) => t.rounds[2].matches.find((m) => m.place === place);
    if (placement !== "none") assert.equal(lines[2].key, by(3)!.a.join("|"));
    if (placement === "all") assert.equal(lines[7].key, by(7)!.b.join("|"));
  }
  assert.deepEqual(koPlaces(8, "all").map((r) => r.places), [[1], [1, 5], [1, 3, 5, 7]]);
});

test("an undrawn match says where its pairs come from, and they do", () => {
  let c = ok(make(8, { placement: "all", courts: 4 }));
  const empty = [...bracket(t0(c)).flat(), ...placementSlots(t0(c))].filter((s) => !s.match);
  assert.deepEqual(feeders({ ko: 2, index: 0, place: 3 }), { won: false, ko: 4, place: 1, games: [1, 2] });
  assert.deepEqual(feeders({ ko: 2, index: 0, place: 7 }), { won: false, ko: 4, place: 5, games: [1, 2] });
  c = playOut(c);
  const t = t0(c);
  const at = (ko: number, place: number) => t.rounds.find((r) => r.ko === ko)!.matches.filter((m) => (m.place ?? 1) === place);
  for (const s of empty) {
    const f = feeders(s);
    const m = at(s.ko, s.place ?? 1)[s.index];
    const [x, y] = f.games.map((g) => at(f.ko, f.place)[g - 1]);
    assert.deepEqual([m.a, m.b], f.won ? [x.a, y.a] : [x.b, y.b]);
  }
});

test("only four or eight pairs, and it switches to and from other formats", () => {
  for (const pairs of [2, 3, 5, 6, 7]) assert.deepEqual(make(pairs, { courts: 1 }), { ok: false, error: "badKnockout" });
  let c = ok(make(4, { format: "americano", rounds: 3, ...defaultPlay("americano"), rules: { play: "time", minutes: 20, tie: "draw", deuce: "adv" }, scoring: { kind: "games" } }));
  const go = (format: string) => run(c, { type: "changeFormat", tournamentId: t0(c).id, format } as Action);
  c = go("knockout");
  assert.equal(t0(c).placement, "all");
  assert.equal(t0(c).rules?.tie, "tiebreak"); // a knockout can't end level
  assert.equal(t0(c).rounds[0].ko, 4);
  c = go("mexicano");
  assert.equal(t0(c).placement, undefined);
  assert.equal(t0(c).teams, undefined);
  assert.equal(t0(c).rounds[0].ko, undefined);
});

test("groups can play for third place too", () => {
  const c = playOut(ok(make(6, { format: "groups", groups: 2, qualifiers: 2, placement: "third" })));
  const last = t0(c).rounds.at(-1)!;
  assert.deepEqual(last.matches.map((m) => m.place), [undefined, 3]);
  assert.equal(standings(t0(c)).lines[2].key, last.matches[1].a.join("|"));
});

test("the ceremony deals whole pairs onto the courts", () => {
  const r = buildReveal(t0(ok(make(4))), null);
  assert.equal(r.steps.length, 4);
  assert.ok(r.steps.every((s) => s.ids.length === 2));
});

test("rules are rebuilt field by field, and must fit the format and scoring", () => {
  const g = { kind: "games" } as const;
  assert.deepEqual(validRules({ play: "time", minutes: 20, tie: "tiebreak", deuce: "golden", note: "<b>" }, "knockout", g), { play: "time", minutes: 20, tie: "tiebreak", deuce: "golden" });
  assert.equal(validRules({ play: "time", minutes: 20, tie: "draw", deuce: "golden" }, "knockout", g), null);
  assert.ok(validRules({ play: "time", minutes: 20, tie: "draw", deuce: "golden" }, "teams", g));
  assert.equal(validRules({ play: "time", minutes: 2, tie: "tiebreak", deuce: "golden" }, "teams", g), null);
  assert.equal(validRules({ play: "points" }, "teams", g), null);
  assert.equal(validRules({ play: "set", games: 6, tie: "supertb", deuce: "adv" }, "teams", g), null);
  assert.deepEqual(rulesOf({ scoring: g }), { play: "free" });
  assert.deepEqual(ruleRows(t0(ok(make(4)))).map((r) => r.value), ["set", "set.tiebreak", "deuce.golden", "losers.third"]);
});

test("changing the rules tells the players, and never recounts a score", () => {
  let c = ok(make(4, { confirm: true }));
  c = run(c, { type: "drawNow", tournamentId: t0(c).id });
  const set = (a: object) => apply(c, { type: "setRules", tournamentId: t0(c).id, scoring: { kind: "games" }, rules: { play: "sets", tie: "set", deuce: "adv" }, ...a } as Action, e);
  c = ok(set({ placement: "none" }));
  assert.equal(t0(c).changes?.at(-1)?.field, "rules");
  assert.equal(undrawn(t0(c)), 1);
  const same = t0(c).changes?.length;
  c = ok(set({ placement: "none" }));
  assert.equal(t0(c).changes?.length, same);
  c = score(c, t0(c).rounds[0].matches[0].id, 2, 1);
  assert.deepEqual(set({ placement: "third" }), { ok: false, error: "rulesLocked" });
  assert.deepEqual(set({ scoring: { kind: "points", total: 24 }, rules: { play: "points" } }), { ok: false, error: "rulesLocked" });
  assert.ok(set({ rules: { play: "time", minutes: 15, tie: "golden", deuce: "golden" } }).ok);
});

test("a knockout by points can be settled by one golden point", () => {
  const c = ok(make(4, { scoring: { kind: "points", total: 24 }, rules: { play: "points" } }));
  const at = (scoreA: number, scoreB: number) => apply(c, { type: "setScore", tournamentId: t0(c).id, matchId: t0(c).rounds[0].matches[0].id, scoreA, scoreB }, e).ok;
  assert.deepEqual([at(12, 12), at(13, 12), at(14, 11), at(14, 10)], [false, true, false, true]);
});

test("the bracket is one image, and after groups too big for one page it follows the lists from the start", () => {
  const pages = paginate(t0(ok(make(4))));
  assert.equal(pages.length, 1);
  assert.ok(pages[0].bracket && pages[0].first);
  const g = ok(make(16, { format: "groups", groups: 2, qualifiers: 2, placement: "third" }));
  for (const c of [g, playOut(g)]) {
    const images = paginate(t0(c));
    assert.ok(images.length > 1 && images.every((p) => !p.overview));
    assert.deepEqual(images.map((p) => !!p.bracket), images.map((_, i) => i === images.length - 1));
    assert.ok(images.every((p) => p.total === images.length));
  }
});
