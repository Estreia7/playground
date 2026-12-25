import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_CLUB, type Club } from "../src/app/padel/core/types.ts";
import { apply, cleanPhone, type Action, type Env } from "../src/app/padel/core/actions.ts";
import { rngFromSeed } from "../src/app/padel/core/schedule.ts";
import { inviteSnapshot } from "../src/app/padel/core/invite.ts";
import { arrivalTime, longDate } from "../src/app/padel/core/when.ts";
import { shownPlace } from "../src/app/padel/core/playerStats.ts";
import { netChanges } from "../src/app/padel/core/changes.ts";
import { calendarFile } from "../src/app/padel/core/calendar.ts";
import { publicTournament } from "../src/app/padel/core/live.ts";

let clock = 0;
function env(seed = 1): Env {
  let n = 0;
  return { rng: rngFromSeed(seed), newId: () => "id" + ++n, now: () => `2026-12-21T20:00:${String(++clock % 60).padStart(2, "0")}.000Z` };
}
const e = env();
function ok(r: ReturnType<typeof apply>): Club {
  assert.ok(r.ok, "action failed: " + JSON.stringify(r));
  if (!r.ok) throw new Error();
  return r.club;
}
const run = (club: Club, a: Action) => ok(apply(club, a, e));
const create = (over: Partial<Extract<Action, { type: "createTournament" }>> = {}) =>
  run(EMPTY_CLUB, {
    type: "createTournament",
    name: "Natal",
    format: "americano",
    scoring: { kind: "points", total: 24 },
    courts: 1,
    rounds: 3,
    players: ["Ana", "Bia", "Rui", "Zé"],
    venue: "padel-blu",
    confirm: true,
    ...over,
  });

test("with confirmation on, nothing is drawn and everyone gets their own link", () => {
  const club = create();
  const t = club.tournaments[0];
  assert.equal(t.status, "pending");
  assert.equal(t.rounds.length, 0);
  assert.equal(t.venue, "padel-blu");
  const tokens = t.playerIds.map((id) => t.invites![id].token);
  assert.equal(new Set(tokens).size, 4);
  assert.ok(tokens.every((s) => s.length >= 12));
});

test("the last yes draws the tournament; a second yes keeps the first time", () => {
  let club = create();
  const t0 = club.tournaments[0];
  const [a, b, c, d] = t0.playerIds.map((id) => t0.invites![id].token);
  club = run(club, { type: "acceptInvite", token: a });
  const first = club.tournaments[0].invites![t0.playerIds[0]].acceptedAt;
  assert.ok(first);
  club = run(club, { type: "acceptInvite", token: a });
  assert.equal(club.tournaments[0].invites![t0.playerIds[0]].acceptedAt, first);
  club = run(club, { type: "acceptInvite", token: b });
  club = run(club, { type: "acceptInvite", token: c });
  assert.equal(club.tournaments[0].status, "pending");
  club = run(club, { type: "acceptInvite", token: d });
  assert.equal(club.tournaments[0].status, "active");
  assert.equal(club.tournaments[0].rounds.length, 3);
  assert.equal(apply(club, { type: "acceptInvite", token: "nope-not-a-token" }, e).ok, false);
});

test("the organiser can confirm for someone, or draw without waiting", () => {
  let club = create({ format: "groups", players: ["A", "B", "C", "D", "E", "F", "G", "H"], groups: 1, qualifiers: 2, courts: 2 });
  const t = club.tournaments[0];
  assert.deepEqual(t.teams?.length, 4);
  club = run(club, { type: "setConfirmed", tournamentId: t.id, playerId: t.playerIds[0], on: true });
  assert.ok(club.tournaments[0].invites![t.playerIds[0]].acceptedAt);
  club = run(club, { type: "drawNow", tournamentId: t.id });
  const drawn = club.tournaments[0];
  assert.equal(drawn.status, "active");
  assert.equal(drawn.groups?.length, 1);
  assert.ok(drawn.rounds.length > 0);
  assert.equal(apply(club, { type: "drawNow", tournamentId: t.id }, e).ok, false);
});

test("public views never carry anyone's link or contacts", () => {
  let club = create();
  const t = club.tournaments[0];
  club = run(club, { type: "savePlayer", playerId: t.playerIds[1], name: "Bia", phone: "912 345 678", email: "bia@x.pt" });
  const token = t.invites![t.playerIds[0]].token;
  const snap = inviteSnapshot(club, token);
  assert.equal(snap.state, "ok");
  const text = JSON.stringify(snap);
  for (const id of t.playerIds) assert.ok(!text.includes(t.invites![id].token), "token leaked");
  assert.ok(!text.includes("912") && !text.includes("bia@x.pt"), "contact leaked");
  assert.equal(snap.state === "ok" && snap.me, t.playerIds[0]);
  assert.ok(!JSON.stringify(publicTournament(t)).includes(token));
  assert.equal(inviteSnapshot(club, "wrongwrongwrong").state, "missing");
});

test("contacts are cleaned and checked", () => {
  assert.equal(cleanPhone("912 345 678"), "+351912345678");
  assert.equal(cleanPhone("+44 7700 900123"), "+447700900123");
  assert.equal(cleanPhone("0034 600 111 222"), "+34600111222");
  assert.equal(cleanPhone("abc"), null);
  assert.equal(cleanPhone(""), "");
  let club = run(EMPTY_CLUB, { type: "savePlayer", name: "Ana", phone: "", email: "ANA@Mail.pt " });
  assert.equal(club.players[0].email, "ana@mail.pt");
  assert.equal(apply(club, { type: "savePlayer", name: "Bia", email: "not-an-email" }, e).ok, false);
  assert.equal(apply(club, { type: "savePlayer", name: "ana" }, e).ok, false);
  club = run(club, { type: "savePlayer", playerId: club.players[0].id, name: "Ana", email: "" });
  assert.equal(club.players[0].email, undefined);
});

test("without confirmation the tournament is drawn at once, as before", () => {
  const club = create({ confirm: false });
  assert.equal(club.tournaments[0].status, "active");
  assert.equal(club.tournaments[0].invites, undefined);
});

test("a tournament has a day and an hour, and players come 15 minutes before", () => {
  const club = create({ name: "", date: "2026-12-27", time: "21:00" });
  const t = club.tournaments[0];
  assert.equal(t.name, "Americano 27/12");
  const snap = inviteSnapshot(club, t.invites![t.playerIds[0]].token);
  assert.ok(snap.state === "ok" && snap.tournament.date === "2026-12-27" && snap.tournament.time === "21:00");
  assert.equal(arrivalTime("21:00"), "20:45");
  assert.equal(arrivalTime("00:10"), "23:55");
  assert.equal(longDate("2026-12-27", "pt"), "Domingo, 27 de dezembro de 2026");
  const moved = run(club, { type: "editTournament", tournamentId: t.id, date: "2027-01-02", time: "10:30" });
  assert.equal(moved.tournaments[0].date, "2027-01-02");
  for (const [date, time] of [["2026-02-30", "21:00"], ["2026-12-27", "24:00"], ["", ""]]) {
    assert.equal(apply(club, { type: "editTournament", tournamentId: t.id, date, time }, e).ok, false);
  }
});

test("editing a tournament records what changed, for the players' pages", () => {
  let club = create({ date: "2026-12-27", time: "21:00" });
  const id = club.tournaments[0].id;
  const edit = (a: object) => (club = run(club, { type: "editTournament", tournamentId: id, ...a }));
  edit({ name: "Natal", time: "20:30" });
  assert.deepEqual(club.tournaments[0].changes?.map((c) => [c.field, c.from, c.to]), [["time", "21:00", "20:30"]]);
  const seen = club.tournaments[0].changes!.at(-1)!.at;
  edit({ time: "20:00", name: "Natal 2026", venue: "albufeira-camping" });
  const t = club.tournaments[0];
  assert.equal(t.name, "Natal 2026");
  // Moved twice reads as one move for someone who missed both.
  assert.deepEqual(netChanges(t.changes).find((c) => c.field === "time")?.from, "21:00");
  assert.deepEqual(netChanges(t.changes, seen).find((c) => c.field === "time")?.from, "20:30");
  edit({ time: "21:00" });
  assert.equal(netChanges(club.tournaments[0].changes).some((c) => c.field === "time"), false);
  assert.equal(apply(club, { type: "editTournament", tournamentId: id, name: "  " }, e).ok, false);
  // Without personal pages there is nobody to tell.
  const plain = create({ confirm: false, date: "2026-12-27", time: "21:00" });
  const moved = run(plain, { type: "editTournament", tournamentId: plain.tournaments[0].id, time: "20:00" });
  assert.equal(moved.tournaments[0].changes, undefined);
});

test("a tournament without a date can be given one", () => {
  let club = create();
  club = run(club, { type: "editTournament", tournamentId: club.tournaments[0].id, date: "2026-12-27" });
  const [c] = club.tournaments[0].changes!;
  assert.ok(c.field === "date" && c.from === undefined && c.to === "2026-12-27");
});

test("the calendar file holds the court's own hour", () => {
  const t = create({ name: "Natal, 1; 2", date: "2026-12-27", time: "21:00" }).tournaments[0];
  const ics = calendarFile(t)!;
  assert.match(ics, /DTSTART:20261227T210000\r\n/);
  assert.ok(ics.includes("SUMMARY:Padel: Natal\\, 1\\; 2"));
  assert.ok(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75));
  assert.equal(calendarFile({ ...t, date: undefined }), null);
});

test("a player's record names only people in this tournament", () => {
  let club = create({ confirm: false, players: ["Ana", "Bia", "Rui", "Fora"], rounds: 1 });
  const old = club.tournaments[0];
  club = run(club, { type: "setScore", tournamentId: old.id, matchId: old.rounds[0].matches[0].id, scoreA: 14, scoreB: 10 });
  club = run(club, { type: "finish", tournamentId: old.id });
  club = run(club, { type: "createTournament", name: "Novo", format: "americano", scoring: { kind: "points", total: 24 }, courts: 1, rounds: 3, players: ["Ana", "Bia", "Rui", "Zé"], confirm: true });
  const t = club.tournaments[0];
  const snap = inviteSnapshot(club, t.invites![t.playerIds[0]].token);
  assert.ok(snap.state === "ok");
  if (snap.state !== "ok") return;
  const outsider = club.players.find((p) => p.name === "Fora")!.id;
  assert.ok(!JSON.stringify(snap).includes(outsider));
  assert.equal(snap.profile.total.played, 1);
  assert.equal(snap.profile.meetings.length, 2);
});

test("photos belong to a player and reach only their tournaments' pages", () => {
  let club = create();
  const t = club.tournaments[0];
  const [ana, bia] = t.playerIds;
  const id = "a".repeat(20);
  club = run(club, { type: "setPhoto", playerId: ana, photo: id });
  club = run(club, { type: "savePlayer", name: "Fora" });
  club = run(club, { type: "setPhoto", playerId: club.players.at(-1)!.id, photo: "b".repeat(20) });
  // Editing contacts keeps the photo.
  club = run(club, { type: "savePlayer", playerId: ana, name: "Ana", phone: "912345678" });
  const snap = inviteSnapshot(club, t.invites![bia].token);
  assert.deepEqual(snap.state === "ok" && snap.photos, { [ana]: id });
  assert.equal(apply(club, { type: "setPhoto", playerId: ana, photo: "../../club" }, e).ok, false);
  club = run(club, { type: "setPhoto", playerId: ana, photo: null });
  assert.equal(club.players.find((p) => p.id === ana)!.photo, undefined);
});

test("a pair's place is counted in pairs", () => {
  assert.deepEqual(shownPlace({ format: "teams", place: 3, field: 8 }), { place: 2, field: 4 });
  assert.deepEqual(shownPlace({ format: "americano", place: 3, field: 8 }), { place: 3, field: 8 });
});

/* ── another format ──────────────────────────────────────────── */

const EIGHT = ["Ana", "Bia", "Rui", "Zé", "Eva", "Gil", "Ivo", "Lia"];
const drawnClub = (over = {}) => {
  const c = create({ players: EIGHT, courts: 2, ...over });
  return run(c, { type: "drawNow", tournamentId: c.tournaments[0].id });
};

test("changing the format draws again, keeps the confirmations and tells the players", () => {
  const before = drawnClub({ name: "", date: "2026-12-27" }).tournaments[0];
  const club = drawnClub({ name: "", date: "2026-12-27" });
  const t = club.tournaments[0];
  const order = [...t.playerIds].reverse();
  const x = run(club, { type: "changeFormat", tournamentId: t.id, format: "teams", order }).tournaments[0];
  assert.equal(before.draws, 1);
  assert.equal(x.draws, 2);
  assert.equal(x.status, "active");
  assert.equal(x.format, "teams");
  assert.deepEqual(x.teams?.[0], [order[0], order[1]]);
  assert.equal(x.plannedRounds, x.rounds.length);
  assert.deepEqual(x.invites, t.invites);
  assert.notEqual(x.name, t.name); // the automatic name says the format
  assert.deepEqual([x.changes?.at(-1)?.field, x.changes?.at(-1)?.from, x.changes?.at(-1)?.to], ["format", "americano", "teams"]);
  assert.equal(publicTournament(x).draws, 2);
});

test("every format can become any other, leaving nothing of the old one behind", () => {
  const all = ["americano", "mexicano", "teams", "groups"] as const;
  for (const from of all)
    for (const to of all) {
      const club = drawnClub({ format: from, ...(from === "groups" && { groups: 1, qualifiers: 2 }) });
      const t = club.tournaments[0];
      const r = apply(club, { type: "changeFormat", tournamentId: t.id, format: to }, e);
      assert.equal(r.ok, from !== to);
      if (!r.ok) continue;
      const x = r.club.tournaments[0];
      assert.ok(x.rounds.length > 0);
      assert.equal(!!x.teams, to === "teams" || to === "groups");
      assert.equal(!!x.groups, to === "groups");
      assert.equal(!!x.groupCount, to === "groups");
      assert.equal(x.name, "Natal");
    }
});

test("asking again clears the confirmations and waits, with the same links", () => {
  const club = drawnClub();
  const t = club.tournaments[0];
  t.invites![t.playerIds[0]].acceptedAt = "2026-12-21T20:00:00.000Z";
  const x = run(club, { type: "changeFormat", tournamentId: t.id, format: "mexicano", reconfirm: true }).tournaments[0];
  assert.equal(x.status, "pending");
  assert.equal(x.rounds.length, 0);
  for (const id of t.playerIds) assert.deepEqual(x.invites?.[id], { token: t.invites?.[id].token });
});

test("a tournament still waiting changes format without a draw", () => {
  const club = create({ players: EIGHT });
  const x = run(club, { type: "changeFormat", tournamentId: club.tournaments[0].id, format: "groups" }).tournaments[0];
  assert.equal(x.status, "pending");
  assert.equal(x.draws, undefined);
  assert.equal(x.groupCount !== undefined && x.qualifiers !== undefined, true);
});

test("the format stays once there is a score, and bad requests are refused", () => {
  const club = drawnClub();
  const t = club.tournaments[0];
  const go = (c: Club, a: object) => apply(c, { type: "changeFormat", tournamentId: t.id, format: "teams", ...a } as Action, e);
  const scored = structuredClone(club);
  scored.tournaments[0].rounds[0].matches[0].scoreA = 14;
  scored.tournaments[0].rounds[0].matches[0].scoreB = 10;
  assert.deepEqual(go(scored, {}), { ok: false, error: "hasScores" });
  assert.equal(go(club, { order: t.playerIds.slice(1) }).ok, false);
  assert.equal(go(club, { order: t.playerIds.map(() => t.playerIds[0]) }).ok, false);
  assert.equal(go(club, { format: "xadrez" }).ok, false);
  const five = drawnClub({ players: EIGHT.slice(0, 5), courts: 1 });
  assert.deepEqual(go(five, { tournamentId: five.tournaments[0].id }), { ok: false, error: "oddTeams" });
});

test("after a draw that didn't wait, players can still confirm and nothing is redrawn", () => {
  let club = create();
  const id = club.tournaments[0].id;
  club = run(club, { type: "drawNow", tournamentId: id });
  const t = club.tournaments[0];
  const [p, q, r, s] = t.playerIds;
  club = run(club, { type: "acceptInvite", token: t.invites![p].token });
  for (const playerId of [q, r, s]) club = run(club, { type: "setConfirmed", tournamentId: id, playerId, on: true });
  const x = club.tournaments[0];
  assert.ok(x.playerIds.every((y) => x.invites![y].acceptedAt));
  assert.deepEqual([x.rounds, x.draws], [t.rounds, 1]);
  club = run(club, { type: "finish", tournamentId: id });
  assert.deepEqual(apply(club, { type: "setConfirmed", tournamentId: id, playerId: q, on: false }, e), { ok: false, error: "finished" });
});

/* ── someone drops out ───────────────────────────────────────── */

const everywhere = (t: Club["tournaments"][0]) => JSON.stringify([t.playerIds, t.teams, t.groups, t.rounds, Object.keys(t.invites ?? {})]);

test("replacing a player redraws, waits or keeps the draw, in every format", () => {
  for (const format of ["americano", "mexicano", "teams", "groups", "knockout"] as const)
    for (const then of ["redraw", "wait", "keep"] as const) {
      let club = drawnClub({ format, ...(format === "groups" && { groups: 1, qualifiers: 2 }) });
      const t = club.tournaments[0];
      const out = t.playerIds[2];
      for (const playerId of t.playerIds) club = run(club, { type: "setConfirmed", tournamentId: t.id, playerId, on: true });
      club = run(club, { type: "replacePlayer", tournamentId: t.id, playerId: out, name: "Nova Pessoa", then });
      const x = club.tournaments[0];
      const into = club.players.find((p) => p.name === "Nova Pessoa")!.id;
      assert.ok(!everywhere(x).includes(`"${out}"`));
      assert.equal(x.playerIds[2], into);
      assert.equal(x.invites![into].acceptedAt, undefined);
      assert.notEqual(x.invites![into].token, t.invites![out].token);
      assert.deepEqual([x.changes!.at(-1)!.from, x.changes!.at(-1)!.to], ["Rui", "Nova Pessoa"]);
      assert.equal(x.status, then === "wait" ? "pending" : "active");
      assert.equal(x.draws, then === "redraw" ? 2 : 1);
      if (then === "keep") assert.deepEqual(x.rounds.map((r) => r.matches.map((m) => m.id)), t.rounds.map((r) => r.matches.map((m) => m.id)));
      if (then === "wait") {
        assert.equal(x.rounds.length, 0);
        // The newcomer was the only one missing: their yes makes the new draw,
        // except with fixed pairs, which the organiser settles first.
        const yes = run(club, { type: "acceptInvite", token: x.invites![into].token });
        assert.equal(yes.tournaments[0].status, x.teams ? "pending" : "active");
        const again = (x.teams ? run(yes, { type: "drawNow", tournamentId: x.id }) : yes).tournaments[0];
        assert.deepEqual([again.status, again.draws, again.groups?.length], ["active", 2, format === "groups" ? 1 : undefined]);
      }
    }
});

test("going back to the confirmations keeps them; results lock both ways", () => {
  let club = drawnClub();
  const id = club.tournaments[0].id;
  const [p] = club.tournaments[0].playerIds;
  club = run(club, { type: "setConfirmed", tournamentId: id, playerId: p, on: true });
  const back = run(club, { type: "undoDraw", tournamentId: id });
  assert.deepEqual([back.tournaments[0].status, back.tournaments[0].rounds.length], ["pending", 0]);
  assert.ok(back.tournaments[0].invites![p].acceptedAt);
  assert.equal(run(back, { type: "drawNow", tournamentId: id }).tournaments[0].draws, 2);
  assert.deepEqual(apply(club, { type: "replacePlayer", tournamentId: id, playerId: p, name: "Bia" }, e), { ok: false, error: "duplicatePlayer" });

  const scored = structuredClone(club);
  Object.assign(scored.tournaments[0].rounds[0].matches[0], { scoreA: 14, scoreB: 10 });
  assert.deepEqual(apply(scored, { type: "undoDraw", tournamentId: id }, e), { ok: false, error: "drawLocked" });
  assert.deepEqual(apply(scored, { type: "replacePlayer", tournamentId: id, playerId: p, name: "Novo" }, e), { ok: false, error: "drawLocked" });
});

test("two players replaced are two pieces of news", () => {
  const c = (at: string, from: string, to: string) => ({ at, field: "player" as const, from, to });
  assert.equal(netChanges([c("1", "Ana", "Eva"), c("2", "Rui", "Gil")]).length, 2);
});

/* ── the pairs ───────────────────────────────────────────────── */

const everyoneIn = (club: Club) => {
  const t = club.tournaments[0];
  for (const playerId of t.playerIds) club = run(club, { type: "setConfirmed", tournamentId: t.id, playerId, on: true });
  return club;
};

test("fixed pairs wait for the organiser once everyone is in, unless told otherwise", () => {
  const waiting = everyoneIn(create({ format: "teams" }));
  assert.equal(waiting.tournaments[0].status, "pending");
  let auto = create({ format: "teams" });
  auto = run(auto, { type: "setAutoDraw", tournamentId: auto.tournaments[0].id, on: true });
  assert.equal(everyoneIn(auto).tournaments[0].status, "active");
  assert.equal(everyoneIn(create()).tournaments[0].status, "active");
  assert.deepEqual(apply(everyoneIn(auto), { type: "setAutoDraw", tournamentId: auto.tournaments[0].id, on: false }, e), { ok: false, error: "notPending" });
});

test("the pairs change after everyone confirmed, and the draw uses them", () => {
  let club = everyoneIn(create({ format: "teams" }));
  const t = club.tournaments[0];
  const [a, b, c, d] = t.playerIds;
  club = run(club, { type: "setPairs", tournamentId: t.id, order: [a, c, b, d] });
  const x = club.tournaments[0];
  assert.deepEqual(x.teams, [[a, c], [b, d]]);
  assert.ok(x.playerIds.every((id) => x.invites![id].acceptedAt));
  // A second try is the same news; back to where it started is none.
  club = run(club, { type: "setPairs", tournamentId: t.id, order: [a, d, b, c] });
  assert.equal(club.tournaments[0].changes!.length, 1);
  assert.equal(netChanges(club.tournaments[0].changes!).length, 1);
  const home = run(club, { type: "setPairs", tournamentId: t.id, order: [d, c, b, a] }).tournaments[0];
  assert.equal(netChanges(home.changes!).length, 0);

  club = run(club, { type: "drawNow", tournamentId: t.id });
  const sides = club.tournaments[0].rounds.flatMap((r) => r.matches.flatMap((m) => [m.a, m.b])).map((s) => [...s].sort().join());
  assert.deepEqual(new Set(sides), new Set([[a, d].sort().join(), [b, c].sort().join()]));
});

test("changing the pairs undoes the draw, or draws again without invites; results lock it", () => {
  for (const confirm of [true, false]) {
    let club = create({ format: "teams", confirm });
    const id = club.tournaments[0].id;
    if (confirm) club = run(club, { type: "drawNow", tournamentId: id });
    const [a, b, c, d] = club.tournaments[0].playerIds;
    // The same pairs in another order: the draw stands.
    assert.equal(run(club, { type: "setPairs", tournamentId: id, order: [d, c, a, b] }).tournaments[0].draws, club.tournaments[0].draws);
    const x = run(club, { type: "setPairs", tournamentId: id, order: [a, c, b, d] }).tournaments[0];
    assert.equal(x.status, confirm ? "pending" : "active");
    assert.equal(x.rounds.length > 0, !confirm);
    for (const order of [[a, b, c], [a, a, b, c], [a, b, c, "x"]])
      assert.deepEqual(apply(club, { type: "setPairs", tournamentId: id, order }, e), { ok: false, error: "badRequest" });
    const scored = structuredClone(club);
    Object.assign(scored.tournaments[0].rounds[0].matches[0], { scoreA: 14, scoreB: 10 });
    assert.deepEqual(apply(scored, { type: "setPairs", tournamentId: id, order: [a, c, b, d] }, e), { ok: false, error: "drawLocked" });
  }
  const solo = create();
  assert.deepEqual(apply(solo, { type: "setPairs", tournamentId: solo.tournaments[0].id, order: solo.tournaments[0].playerIds }, e), { ok: false, error: "badRequest" });
});
