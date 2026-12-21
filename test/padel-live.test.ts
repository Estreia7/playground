import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_CLUB, type Club, type Tournament } from "../src/app/padel/core/types.ts";
import { apply, LIVE_CODE_LENGTH, type Action, type Env } from "../src/app/padel/core/actions.ts";
import { rngFromSeed } from "../src/app/padel/core/schedule.ts";
import { bracket, champions, changedMatches, leaders, onCourt, recent } from "../src/app/padel/core/live.ts";

function env(seed = 1): Env {
  let n = 0;
  return { rng: rngFromSeed(seed), newId: () => "id" + ++n, now: () => "2026-12-02T20:00:00.000Z" };
}

const names = (n: number) => Array.from({ length: n }, (_, i) => "P" + (i + 1));

function ok(r: ReturnType<typeof apply>): Club {
  assert.ok(r.ok, "action failed: " + JSON.stringify(r));
  if (!r.ok) throw new Error();
  return r.club;
}

function create(over: Partial<Extract<Action, { type: "createTournament" }>> = {}, club: Club = EMPTY_CLUB, e: Env = env()): Club {
  return ok(
    apply(
      club,
      {
        type: "createTournament",
        name: "",
        format: "americano",
        scoring: { kind: "points", total: 24 },
        courts: 2,
        rounds: 7,
        players: names(8),
        ...over,
      },
      e,
    ),
  );
}

function score(club: Club, t: Tournament, matchId: string, a: number, b: number): Club {
  return ok(apply(club, { type: "setScore", tournamentId: t.id, matchId, scoreA: a, scoreB: b }, env()));
}

/* ── switching the screen on and off ──────────────────────── */

test("the first switch-on makes a short code; off and on again keeps it", () => {
  let club = create();
  const id = club.tournaments[0].id;
  assert.equal(club.tournaments[0].live, undefined);

  club = ok(apply(club, { type: "setLive", tournamentId: id, on: true }, env(3)));
  const code = club.tournaments[0].live?.code ?? "";
  assert.equal(code.length, LIVE_CODE_LENGTH);
  assert.match(code, /^[2-9A-HJKMNP-Z]+$/, "no 0, 1, I, L or O");
  assert.equal(club.tournaments[0].live?.on, true);

  club = ok(apply(club, { type: "setLive", tournamentId: id, on: false }, env(4)));
  assert.deepEqual(club.tournaments[0].live, { code, on: false });
  club = ok(apply(club, { type: "setLive", tournamentId: id, on: true }, env(5)));
  assert.deepEqual(club.tournaments[0].live, { code, on: true });
});

test("two tournaments never share a code, and bad requests are refused", () => {
  const e = env();
  let club = create({}, EMPTY_CLUB, e);
  club = create({ players: names(8).map((n) => n + "x") }, club, e);
  assert.notEqual(club.tournaments[0].id, club.tournaments[1].id);
  const [a, b] = club.tournaments;
  // The same seed would draw the same code; the second must still differ.
  club = ok(apply(club, { type: "setLive", tournamentId: a.id, on: true }, env(9)));
  club = ok(apply(club, { type: "setLive", tournamentId: b.id, on: true }, env(9)));
  assert.notEqual(club.tournaments[0].live?.code, club.tournaments[1].live?.code);

  assert.deepEqual(apply(club, { type: "setLive", tournamentId: "nope", on: true }, env()), { ok: false, error: "notFound" });
  assert.deepEqual(
    apply(club, { type: "setLive", tournamentId: a.id, on: "yes" as unknown as boolean }, env()),
    { ok: false, error: "badRequest" },
  );
});

/* ── leaders ───────────────────────────────────────────────── */

test("leaders count wins per player, points per duo, the biggest win and a running streak", () => {
  let club = create();
  let t = club.tournaments[0];
  const r1 = t.rounds[0];
  club = score(club, t, r1.matches[0].id, 20, 4);
  club = score(club, t, r1.matches[1].id, 13, 11);
  t = club.tournaments[0];

  const lead = leaders(t);
  assert.equal(lead.points, 48);
  assert.equal(lead.biggestWin?.margin, 16);
  assert.equal(lead.biggestWin?.match.id, r1.matches[0].id);
  // Four players have one win each; the 20–4 winners come first on difference.
  assert.equal(lead.wins.length, 3);
  assert.equal(lead.wins[0].won, 1);
  assert.deepEqual([...lead.wins[0].ids].sort(), [r1.matches[0].a[0]].sort());
  assert.equal(lead.pairs[0].pointsFor, 20);
  assert.deepEqual([...lead.pairs[0].ids].sort(), [...r1.matches[0].a].sort());
  // One win is not a streak yet.
  assert.equal(lead.streak, null);
});

test("fixed pairs are counted as pairs, and a streak needs two wins in a row", () => {
  let club = create({ format: "teams", courts: 2 });
  let t = club.tournaments[0];
  const best = t.teams![0];
  for (const r of t.rounds) {
    for (const m of r.matches) {
      const bestIsA = m.a[0] === best[0];
      const bestIsB = m.b[0] === best[0];
      club = score(club, t, m.id, bestIsB ? 5 : 19, bestIsB ? 19 : 5);
      void bestIsA;
    }
  }
  t = club.tournaments[0];
  const lead = leaders(t);
  assert.equal(lead.wins[0].ids.length, 2, "pairs, not players");
  assert.deepEqual([...lead.wins[0].ids].sort(), [...best].sort());
  assert.ok(lead.streak && lead.streak.count >= 2);
});

/* ── on court, changes ─────────────────────────────────────── */

test("on court is the first round still missing a score, with the next one", () => {
  let club = create();
  let t = club.tournaments[0];
  assert.equal(onCourt(t).now?.n, 1);
  assert.equal(onCourt(t).next?.n, 2);
  for (const m of t.rounds[0].matches) club = score(club, t, m.id, 12, 12);
  t = club.tournaments[0];
  assert.equal(onCourt(t).now?.n, 2);
});

test("changedMatches lists the scores that differ between two versions", () => {
  let club = create();
  const before = club.tournaments[0];
  const m = before.rounds[0].matches[0];
  club = score(club, before, m.id, 15, 9);
  const after = club.tournaments[0];
  assert.deepEqual(changedMatches(before, after), [m.id]);
  assert.deepEqual(changedMatches(after, after), []);
  assert.deepEqual(changedMatches(null, after), []);
});

/* ── bracket ───────────────────────────────────────────────── */

test("the bracket has its full shape from the start, seeded by group place", () => {
  const club = create({ format: "groups", players: names(16), courts: 2, rounds: 0, groups: 2, qualifiers: 2 });
  const t = club.tournaments[0];
  const b = bracket(t);
  assert.deepEqual(
    b.map((r) => r.length),
    [2, 1],
    "two semi-finals, one final",
  );
  // 1st of A plays 2nd of B, 1st of B plays 2nd of A.
  const [sf1, sf2] = b[0];
  assert.deepEqual(
    sf1.seeds?.map((s) => [s.place, s.group]),
    [
      [1, 0],
      [2, 1],
    ],
  );
  assert.deepEqual(
    sf2.seeds?.map((s) => [s.place, s.group]),
    [
      [1, 1],
      [2, 0],
    ],
  );
  assert.equal(b[1][0].match, null);
  assert.equal(champions(t), null);
});

test("once every match is played the bracket holds the matches and the champions", () => {
  let club = create({ format: "groups", players: names(16), courts: 2, rounds: 0, groups: 2, qualifiers: 2 });
  for (let guard = 0; guard < 20; guard++) {
    const t = club.tournaments[0];
    const open = t.rounds.flatMap((r) => r.matches).filter((m) => m.scoreA === null);
    if (!open.length) break;
    for (const m of open) club = score(club, t, m.id, 16, 8);
  }
  const t = club.tournaments[0];
  const b = bracket(t);
  assert.ok(b.every((r) => r.every((s) => s.match && !s.seeds)));
  const final = t.rounds.find((r) => r.ko === 2)!.matches[0];
  assert.deepEqual(champions(t), final.a);
});

test("recent lists the scores saved last, newest first, and forgets a cleared one", () => {
  let n = 0;
  const clock: Env = { ...env(), now: () => `2026-12-02T20:00:${String(++n).padStart(2, "0")}.000Z` };
  let club = create({}, EMPTY_CLUB, clock);
  const t = club.tournaments[0];
  const [m1, m2] = t.rounds[0].matches;
  const m3 = t.rounds[1].matches[0];
  const set = (id: string, a: number | null, b: number | null) =>
    (club = ok(apply(club, { type: "setScore", tournamentId: t.id, matchId: id, scoreA: a, scoreB: b }, clock)));
  set(m3.id, 14, 10);
  set(m1.id, 13, 11);
  set(m2.id, 20, 4);
  assert.deepEqual(recent(club.tournaments[0]).map(({ m }) => m.id), [m2.id, m1.id, m3.id]);
  // Fixing an old score brings it to the front.
  set(m3.id, 15, 9);
  assert.deepEqual(recent(club.tournaments[0], 2).map(({ m }) => m.id), [m3.id, m2.id]);
  set(m2.id, null, null);
  const after = club.tournaments[0].rounds[0].matches.find((m) => m.id === m2.id)!;
  assert.equal(after.scoredAt, undefined);
  assert.deepEqual(recent(club.tournaments[0]).map(({ m }) => m.id), [m3.id, m1.id]);
});
