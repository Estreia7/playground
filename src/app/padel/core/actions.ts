import { LIMITS, VENUES, drawsItself, isKnockoutFormat, isPairFormat } from "./types.ts";
import type { Change, Club, Format, GroupGames, Invite, Pair, Placement, Player, Rules, Scoring, Tournament, VenueId } from "./types.ts";
import {
  KNOCKOUT_PAIRS,
  defaultShape,
  drawGroups,
  firstKnockoutRound,
  gameOptions,
  knockoutRounds,
  refreshBracket,
  validShape,
  type GroupShape,
} from "./groups.ts";
import { americanoSchedule, groupsSchedule, maxCourts, mexicanoRound, shuffle, suggestedRounds, teamsSchedule, type Rng } from "./schedule.ts";
import { rulesFor, rulesOf, validRules } from "./rules.ts";
import { hasScores, isScored, roundComplete, standings } from "./standings.ts";
import { validDate, validTime } from "./when.ts";

/* Every change to the club goes through `apply`: the phone sends an action,
   the server applies it to the latest saved club and returns the result. Two
   people entering scores on different courts at once therefore never
   overwrite each other — each action lands on whatever the other just saved.

   Errors come back as short codes; the screen turns them into words. */

export type Action =
  | {
      type: "createTournament";
      name: string;
      format: Format;
      scoring: Scoring;
      rules?: Rules;
      /** Formats with a knockout: who plays on after losing. */
      placement?: Placement;
      courts: number;
      rounds: number;
      /** Player names in order. For fixed teams and groups, consecutive
          names are partners: 1+2, 3+4, … */
      players: string[];
      /** Groups format: how many groups, how many pairs go through from each,
          how many more as the best of the next place, and the matches each
          pair plays in its group. */
      groups?: number;
      qualifiers?: number;
      wildcards?: number;
      groupGames?: GroupGames;
      venue?: VenueId;
      /** "2026-12-27" and "21:00". */
      date?: string;
      time?: string;
      /** Ask the players to confirm first: the draw waits for them. */
      confirm?: boolean;
    }
  | { type: "setScore"; tournamentId: string; matchId: string; scoreA: number | null; scoreB: number | null }
  | { type: "nextRound"; tournamentId: string }
  | { type: "finish"; tournamentId: string }
  | { type: "reopen"; tournamentId: string }
  | { type: "deleteTournament"; tournamentId: string }
  /** Switches the tournament's public live screen on or off. */
  | { type: "setLive"; tournamentId: string; on: boolean }
  | { type: "renamePlayer"; playerId: string; name: string }
  /** Two entries that are the same person (a typo made a second one): every
      match of `fromId` becomes `intoId`'s, and `fromId` is removed. */
  | { type: "mergePlayers"; fromId: string; intoId: string }
  /** Adds a player (no id) or changes one: name and contacts. Empty clears a contact. */
  | { type: "savePlayer"; playerId?: string; name: string; phone?: string; email?: string }
  /** Points a player at a stored photo, or at none. */
  | { type: "setPhoto"; playerId: string; photo: string | null }
  /** The winners' photo of a finished tournament, or none. */
  | { type: "setWinnersPhoto"; tournamentId: string; photo: string | null }
  /** A player saying yes through their personal link. */
  | { type: "acceptInvite"; token: string }
  /** The organiser marking someone as confirmed (they said yes in person), or not. */
  | { type: "setConfirmed"; tournamentId: string; playerId: string; on: boolean }
  /** Changes a tournament's details. Only the fields given are changed. */
  | { type: "editTournament"; tournamentId: string; name?: string; venue?: VenueId; date?: string; time?: string }
  /** The organiser drawing without waiting for everyone. */
  | { type: "drawNow"; tournamentId: string }
  /** Another format, before any score. `order` is the same players in the
      order that makes the pairs. With `reconfirm` everyone is asked again.
      A groups tournament can also change to groups set up another way. */
  | {
      type: "changeFormat";
      tournamentId: string;
      format: Format;
      order?: string[];
      reconfirm?: boolean;
      placement?: Placement;
      groups?: number;
      qualifiers?: number;
      wildcards?: number;
      groupGames?: GroupGames;
    }
  /** Other pairs, before any score: the same players in the order that makes
      them. Matches already drawn are thrown away, to be drawn when ready. */
  | { type: "setPairs"; tournamentId: string; order: string[] }
  /** Whether the last yes draws the matches, or they wait for the organiser. */
  | { type: "setAutoDraw"; tournamentId: string; on: boolean }
  /** Throws the draw away and goes back to waiting for the players. */
  | { type: "undoDraw"; tournamentId: string }
  /** Someone drops out and `name` comes in, before any score. For a tournament
      already drawn, `then` says what happens to the draw: made again now, made
      again once the newcomer confirms, or kept, with them in the same place. */
  | { type: "replacePlayer"; tournamentId: string; playerId: string; name: string; then?: "redraw" | "wait" | "keep" }
  /** What was agreed about the matches. Once there are scores, only what
      doesn't touch them. */
  | { type: "setRules"; tournamentId: string; scoring: Scoring; rules: Rules; placement?: Placement };

export type ErrorCode =
  | "badRequest"
  | "notFound"
  | "tooFewPlayers"
  | "tooManyPlayers"
  | "duplicatePlayer"
  | "oddTeams"
  | "badCourts"
  | "badRounds"
  | "badScore"
  | "roundIncomplete"
  | "allRoundsPlayed"
  | "finished"
  | "nameTaken"
  | "badName"
  | "badGroups"
  | "needWinner"
  | "sameTournament"
  | "badPhone"
  | "badEmail"
  | "badPhoto"
  | "badWhen"
  | "notPending"
  | "notFinished"
  | "hasScores"
  | "rulesLocked"
  | "drawLocked"
  | "badKnockout"
  | "badRules"
  | "pending";

export type Result = { ok: true; club: Club; id?: string } | { ok: false; error: ErrorCode };

export interface Env {
  rng: Rng;
  newId: () => string;
  now: () => string;
  /** Secrets for invite links. The server uses crypto; without it, tokens come
      from `rng` (tests stay repeatable). */
  newToken?: () => string;
}

const fail = (error: ErrorCode): Result => ({ ok: false, error });

export const cleanName = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, LIMITS.maxNameLength) : "");

const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" }) === 0;

const PHOTO_ID = /^[\w-]{20}$/;
const FORMATS: Format[] = ["americano", "mexicano", "teams", "groups", "knockout"];
const PLACEMENTS: Placement[] = ["none", "third", "all"];

const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);

function validScoring(s: unknown): Scoring | null {
  if (!s || typeof s !== "object") return null;
  const v = s as { kind?: unknown; total?: unknown };
  if (v.kind === "games") return { kind: "games" };
  if (v.kind === "points" && isInt(v.total) && v.total >= LIMITS.minPointsTotal && v.total <= LIMITS.maxPointsTotal) {
    return { kind: "points", total: v.total };
  }
  return null;
}

export function apply(club: Club, action: Action, env: Env): Result {
  if (!action || typeof action !== "object") return fail("badRequest");
  switch (action.type) {
    case "createTournament":
      return createTournament(club, action, env);
    case "setScore":
      return setScore(club, action, env);
    case "nextRound":
      return nextRound(club, action.tournamentId, env);
    case "finish":
    case "reopen": {
      const t = club.tournaments.find((x) => x.id === action.tournamentId);
      if (!t) return fail("notFound");
      if (t.status === "pending") return fail("pending");
      const next: Tournament =
        action.type === "finish" ? { ...t, status: "finished", finishedAt: env.now() } : { ...t, status: "active", finishedAt: undefined };
      return { ok: true, club: replace(club, next) };
    }
    case "setLive": {
      const t = club.tournaments.find((x) => x.id === action.tournamentId);
      if (!t || typeof action.on !== "boolean") return fail(t ? "badRequest" : "notFound");
      const code = t.live?.code ?? newLiveCode(club, env.rng);
      return { ok: true, club: replace(club, { ...t, live: { code, on: action.on } }) };
    }
    case "deleteTournament": {
      if (!club.tournaments.some((x) => x.id === action.tournamentId)) return fail("notFound");
      return { ok: true, club: { ...club, tournaments: club.tournaments.filter((x) => x.id !== action.tournamentId) } };
    }
    case "renamePlayer": {
      const name = cleanName(action.name);
      if (!name) return fail("badName");
      if (!club.players.some((p) => p.id === action.playerId)) return fail("notFound");
      if (club.players.some((p) => p.id !== action.playerId && sameName(p.name, name))) return fail("nameTaken");
      return {
        ok: true,
        club: { ...club, players: club.players.map((p) => (p.id === action.playerId ? { ...p, name } : p)) },
      };
    }
    case "mergePlayers":
      return mergePlayers(club, action.fromId, action.intoId);
    case "savePlayer":
      return savePlayer(club, action, env);
    case "setPhoto": {
      const { playerId, photo } = action;
      if (photo !== null && (typeof photo !== "string" || !PHOTO_ID.test(photo))) return fail("badPhoto");
      if (!club.players.some((p) => p.id === playerId)) return fail("notFound");
      const players = club.players.map((p) => {
        if (p.id !== playerId) return p;
        const { photo: _old, ...rest } = p;
        void _old;
        return photo ? { ...rest, photo } : rest;
      });
      return { ok: true, club: { ...club, players }, id: playerId };
    }
    case "setWinnersPhoto": {
      const { photo } = action;
      const t = club.tournaments.find((x) => x.id === action.tournamentId);
      if (!t) return fail("notFound");
      if (photo !== null && (typeof photo !== "string" || !PHOTO_ID.test(photo))) return fail("badPhoto");
      if (t.status !== "finished") return fail("notFinished");
      const { winnersPhoto: _old, ...rest } = t;
      void _old;
      return { ok: true, club: replace(club, photo ? { ...rest, winnersPhoto: photo } : rest), id: t.id };
    }
    case "acceptInvite":
      return acceptInvite(club, action.token, env);
    case "setConfirmed": {
      const t = club.tournaments.find((x) => x.id === action.tournamentId);
      if (!t) return fail("notFound");
      // Still open after a draw that didn't wait for everyone.
      if (t.status === "finished") return fail("finished");
      if (!t.invites) return fail("notPending");
      const inv = t.invites[action.playerId];
      if (!inv || typeof action.on !== "boolean") return fail(inv ? "badRequest" : "notFound");
      const next: Invite = action.on ? { ...inv, acceptedAt: inv.acceptedAt ?? env.now() } : { token: inv.token };
      return settle(club, { ...t, invites: { ...t.invites, [action.playerId]: next } }, env);
    }
    case "editTournament":
      return editTournament(club, action, env);
    case "changeFormat":
      return changeFormat(club, action, env);
    case "setPairs":
      return setPairs(club, action, env);
    case "setAutoDraw": {
      const t = club.tournaments.find((x) => x.id === action.tournamentId);
      if (!t) return fail("notFound");
      if (t.status !== "pending") return fail("notPending");
      if (typeof action.on !== "boolean") return fail("badRequest");
      return { ok: true, club: replace(club, { ...t, autoDraw: action.on }), id: t.id };
    }
    case "undoDraw": {
      const t = club.tournaments.find((x) => x.id === action.tournamentId);
      if (!t) return fail("notFound");
      if (t.status === "finished") return fail("finished");
      if (hasScores(t)) return fail("drawLocked");
      if (t.status === "pending" || !t.invites) return fail("badRequest");
      return { ok: true, club: replace(club, undrawn(t)), id: t.id };
    }
    case "replacePlayer":
      return replacePlayer(club, action, env);
    case "setRules":
      return setRules(club, action, env);
    case "drawNow": {
      const t = club.tournaments.find((x) => x.id === action.tournamentId);
      if (!t) return fail("notFound");
      if (t.status !== "pending") return fail("notPending");
      return { ok: true, club: replace(club, draw(t, env)), id: t.id };
    }
    default:
      return fail("badRequest");
  }
}

/* Live screen codes go in a short link read off a phone or typed from a TV, so
   they leave out the characters people confuse: 0/O, 1/I/L. Five of the
   remaining 30 make 24 million codes — far more than a club will ever use, and
   too many to find one by guessing. */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const LIVE_CODE_LENGTH = 5;

export const normalizeLiveCode = (s: string) => s.trim().toUpperCase();

function newLiveCode(club: Club, rng: Rng): string {
  const taken = new Set(club.tournaments.map((t) => t.live?.code));
  for (;;) {
    let code = "";
    for (let i = 0; i < LIVE_CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
    if (!taken.has(code)) return code;
  }
}

function replace(club: Club, t: Tournament): Club {
  return { ...club, tournaments: club.tournaments.map((x) => (x.id === t.id ? t : x)) };
}

type GroupSetup = Pick<Tournament, "groupCount" | "qualifiers" | "wildcards" | "groupGames">;

/** How the groups were asked for, as the tournament keeps it, or null when it
    doesn't work for this many pairs. */
function groupSetup(pairs: number, a: Partial<GroupShape> & { groupGames?: GroupGames }): GroupSetup | null {
  const { groups = 0, qualifiers = 0, wildcards = 0, groupGames = "all" } = a;
  if (!validShape(pairs, { groups, qualifiers, wildcards }) || !gameOptions(pairs, groups).includes(groupGames)) return null;
  return { groupCount: groups, qualifiers, ...(wildcards > 0 && { wildcards }), ...(groupGames !== "all" && { groupGames }) };
}

function createTournament(club: Club, a: Extract<Action, { type: "createTournament" }>, env: Env): Result {
  if (!FORMATS.includes(a.format)) return fail("badRequest");
  const scoring = validScoring(a.scoring);
  if (!scoring) return fail("badScore");
  if (!Array.isArray(a.players)) return fail("badRequest");

  const names = a.players.map(cleanName).filter(Boolean);
  if (names.length < LIMITS.minPlayers) return fail("tooFewPlayers");
  if (names.length > LIMITS.maxPlayers) return fail("tooManyPlayers");
  for (let i = 0; i < names.length; i++) {
    if (names.slice(0, i).some((n) => sameName(n, names[i]))) return fail("duplicatePlayer");
  }
  if (isPairFormat(a.format) && names.length % 2 === 1) return fail("oddTeams");
  const setup = a.format === "groups" ? groupSetup(names.length / 2, a) : null;
  if (a.format === "groups" && !setup) return fail("badGroups");
  if (a.format === "knockout" && !KNOCKOUT_PAIRS.includes(names.length / 2)) return fail("badKnockout");
  const rules = a.rules === undefined ? undefined : validRules(a.rules, a.format, scoring);
  if (rules === null || (a.placement !== undefined && !PLACEMENTS.includes(a.placement))) return fail("badRules");

  const courtsMax = maxCourts(names.length, a.format);
  if (!isInt(a.courts) || a.courts < 1 || a.courts > courtsMax) return fail("badCourts");
  if (!isPairFormat(a.format) && (!isInt(a.rounds) || a.rounds < 1 || a.rounds > LIMITS.maxRounds)) {
    return fail("badRounds");
  }

  // Known names map to the same person, so the ranking follows them.
  const players: Player[] = club.players.slice();
  const ids = names.map((name) => {
    const known = players.find((p) => sameName(p.name, name));
    if (known) return known.id;
    const p: Player = { id: env.newId(), name, createdAt: env.now() };
    players.push(p);
    return p.id;
  });

  if (a.venue !== undefined && !VENUES.some((v) => v.id === a.venue)) return fail("badRequest");
  if ((a.date !== undefined && !validDate(a.date)) || (a.time !== undefined && !validTime(a.time))) return fail("badWhen");

  const t: Tournament = {
    id: env.newId(),
    name: cleanName(a.name) || defaultName(a.format, a.date ?? env.now()),
    format: a.format,
    scoring,
    courts: a.courts,
    playerIds: ids,
    plannedRounds: a.rounds,
    rounds: [],
    status: "pending",
    createdAt: env.now(),
  };
  if (a.venue) t.venue = a.venue;
  if (a.date) t.date = a.date;
  if (a.time) t.time = a.time;
  // Pairs are who the organiser put together; groups are drawn later.
  if (isPairFormat(a.format)) {
    t.teams = [];
    for (let i = 0; i < ids.length; i += 2) t.teams.push([ids[i], ids[i + 1]]);
  }
  if (rules) t.rules = rules;
  if (a.placement && isKnockoutFormat(a.format)) t.placement = a.placement;
  Object.assign(t, setup);

  let made: Tournament;
  if (a.confirm) {
    const taken = new Set(club.tournaments.flatMap((x) => Object.values(x.invites ?? {}).map((v) => v.token)));
    const invites: Record<string, Invite> = {};
    for (const id of ids) {
      let token = newToken(env);
      while (taken.has(token)) token = newToken(env);
      taken.add(token);
      invites[id] = { token };
    }
    made = { ...t, invites };
  } else {
    made = draw(t, env);
  }
  return { ok: true, club: { ...club, players, tournaments: [made, ...club.tournaments] }, id: made.id };
}

/** Old changes nobody needs any more fall off the end. */
const MAX_CHANGES = 30;

function editTournament(club: Club, a: Extract<Action, { type: "editTournament" }>, env: Env): Result {
  const t = club.tournaments.find((x) => x.id === a.tournamentId);
  if (!t) return fail("notFound");
  const name = a.name === undefined ? undefined : cleanName(a.name);
  if (name === "") return fail("badName");
  if (a.venue !== undefined && !VENUES.some((v) => v.id === a.venue)) return fail("badRequest");
  if ((a.date !== undefined && !validDate(a.date)) || (a.time !== undefined && !validTime(a.time))) return fail("badWhen");

  const next: Tournament = { ...t };
  const changes: Change[] = [];
  const set = <F extends "name" | "venue" | "date" | "time">(field: F, to: Tournament[F] | undefined) => {
    const from = t[field] as string | undefined;
    if (to === undefined || to === from) return;
    changes.push({ at: env.now(), field, ...(from !== undefined && { from }), to: String(to) });
    next[field] = to;
  };
  set("name", name);
  set("venue", a.venue);
  set("date", a.date);
  set("time", a.time);
  // Only players with a page have somewhere to read it, and once it is over
  // a correction is no news.
  if (changes.length > 0 && t.invites && t.status !== "finished") {
    next.changes = [...(t.changes ?? []), ...changes].slice(-MAX_CHANGES);
  }
  return { ok: true, club: replace(club, next), id: t.id };
}

const samePlayers = (ids: unknown, players: readonly string[]) =>
  Array.isArray(ids) && ids.length === players.length && new Set(ids).size === ids.length && ids.every((id) => players.includes(id));

/** Changes the format of a tournament nobody has scored in yet. What was
    drawn no longer means anything, so it is drawn again, unless it is still
    waiting for its players or they are asked to confirm once more. */
function changeFormat(club: Club, a: Extract<Action, { type: "changeFormat" }>, env: Env): Result {
  const t = club.tournaments.find((x) => x.id === a.tournamentId);
  if (!t) return fail("notFound");
  if (t.status === "finished") return fail("finished");
  if (hasScores(t)) return fail("hasScores");
  const regroup = a.format === "groups" && a.groups !== undefined;
  if (!FORMATS.includes(a.format) || (a.format === t.format && !regroup)) return fail("badRequest");
  if (a.placement !== undefined && !PLACEMENTS.includes(a.placement)) return fail("badRules");

  const ids = a.order ?? t.playerIds;
  if (!samePlayers(ids, t.playerIds)) return fail("badRequest");
  const pairs = isPairFormat(a.format);
  if (pairs && ids.length % 2 === 1) return fail("oddTeams");
  const setup = a.format === "groups" ? groupSetup(ids.length / 2, regroup ? a : (defaultShape(ids.length / 2) ?? {})) : null;
  if (a.format === "groups" && !setup) return fail("badGroups");
  if (a.format === "knockout" && !KNOCKOUT_PAIRS.includes(ids.length / 2)) return fail("badKnockout");

  // Everything that belonged to the old format goes.
  const { teams: _t, groups: _g, groupCount: _c, qualifiers: _q, wildcards: _w, groupGames: _n, placement: _p, ...rest } = t;
  void [_t, _g, _c, _q, _w, _n, _p];
  const courts = Math.min(t.courts, maxCourts(ids.length, a.format));
  const next: Tournament = {
    ...rest,
    format: a.format,
    playerIds: [...ids],
    courts,
    plannedRounds: suggestedRounds(ids.length, courts),
    rounds: [],
  };
  // A name nobody typed says the format, so it follows it.
  const day = t.date ?? t.createdAt;
  if (t.name === defaultName(t.format, day)) next.name = defaultName(a.format, day);
  if (pairs) {
    next.teams = [];
    for (let i = 0; i < ids.length; i += 2) next.teams.push([ids[i], ids[i + 1]]);
  }
  if (t.rules) next.rules = rulesFor(t.rules, a.format);
  if (isKnockoutFormat(a.format)) next.placement = a.placement ?? t.placement ?? "all";
  Object.assign(next, setup);
  if (t.invites) {
    // The same format set up another way is news about the rules.
    const news =
      a.format === t.format
        ? { field: "rules" as const, from: "groups " + setupOf(t), to: "groups " + setupOf(next) }
        : { field: "format" as const, from: t.format, to: a.format };
    next.changes = [...(t.changes ?? []), { at: env.now(), ...news }].slice(-MAX_CHANGES);
    if (a.reconfirm) {
      next.status = "pending";
      next.invites = Object.fromEntries(Object.entries(t.invites).map(([id, inv]) => [id, { token: inv.token }]));
    }
  }
  return { ok: true, club: replace(club, next.status === "pending" ? next : draw(next, env)), id: t.id };
}

const setupOf = (t: Tournament) => JSON.stringify([t.groupCount, t.qualifiers, t.wildcards ?? 0, t.groupGames ?? "all", t.placement ?? "none"]);

function setRules(club: Club, a: Extract<Action, { type: "setRules" }>, env: Env): Result {
  const t = club.tournaments.find((x) => x.id === a.tournamentId);
  if (!t) return fail("notFound");
  if (t.status === "finished") return fail("finished");
  const scoring = validScoring(a.scoring);
  if (!scoring) return fail("badScore");
  const rules = validRules(a.rules, t.format, scoring);
  if (!rules || (a.placement !== undefined && !PLACEMENTS.includes(a.placement))) return fail("badRules");
  const placement = isKnockoutFormat(t.format) ? (a.placement ?? t.placement) : undefined;

  // Scores already in were counted the old way.
  const counted = (s: Scoring) => (s.kind === "points" ? s.total : 0);
  if (counted(scoring) !== counted(t.scoring) && hasScores(t)) return fail("rulesLocked");
  const placed = (placement ?? "none") !== (t.placement ?? "none");
  if (placed && t.rounds.some((r) => r.ko && r.matches.some(isScored))) return fail("rulesLocked");

  const next: Tournament = { ...t, scoring, rules };
  if (placement) next.placement = placement;
  const said = (x: Tournament) => JSON.stringify([counted(x.scoring), rulesOf(x), x.placement ?? "none"]);
  if (t.invites && said(t) !== said(next)) {
    next.changes = [...(t.changes ?? []), { at: env.now(), field: "rules" as const, from: said(t), to: said(next) }].slice(-MAX_CHANGES);
  }
  return { ok: true, club: replace(club, refreshBracket(next, env.newId)), id: t.id };
}

/** The tournament as it was before its draw. */
function undrawn(t: Tournament): Tournament {
  const { groups, ...rest } = t;
  return { ...rest, status: "pending", rounds: [], ...(groups && { groupCount: t.groupCount ?? groups.length }) };
}

/** Who plays with whom, whatever the order. */
const pairsKey = (teams: readonly Pair[]) => JSON.stringify(teams.map((p) => [...p].sort().join("+")).sort());

function setPairs(club: Club, a: Extract<Action, { type: "setPairs" }>, env: Env): Result {
  const t = club.tournaments.find((x) => x.id === a.tournamentId);
  if (!t) return fail("notFound");
  if (t.status === "finished") return fail("finished");
  if (hasScores(t)) return fail("drawLocked");
  const ids = a.order;
  if (!isPairFormat(t.format) || !t.teams || !samePlayers(ids, t.playerIds)) return fail("badRequest");

  const teams: Pair[] = [];
  for (let i = 0; i < ids.length; i += 2) teams.push([ids[i], ids[i + 1]]);
  const [from, to] = [pairsKey(t.teams), pairsKey(teams)];
  // The same people together: only the order may differ, so the draw stands.
  if (from === to) return { ok: true, club: replace(club, { ...t, playerIds: [...ids], teams }), id: t.id };

  let next: Tournament = { ...t, playerIds: [...ids], teams };
  if (t.invites) {
    // Trying a few pairings in a row is one piece of news, not five.
    const before = t.changes ?? [];
    const last = before.at(-1);
    const again = last?.field === "pairs";
    const change: Change = { at: env.now(), field: "pairs", from: again ? last.from : from, to };
    next.changes = [...(again ? before.slice(0, -1) : before), change].slice(-MAX_CHANGES);
  }
  // Without invites there is no waiting page to go back to.
  if (t.status === "active") next = t.invites ? undrawn(next) : draw(undrawn(next), env);
  return { ok: true, club: replace(club, next), id: t.id };
}

function replacePlayer(club: Club, a: Extract<Action, { type: "replacePlayer" }>, env: Env): Result {
  const t = club.tournaments.find((x) => x.id === a.tournamentId);
  if (!t || !t.playerIds.includes(a.playerId)) return fail("notFound");
  if (t.status === "finished") return fail("finished");
  if (hasScores(t)) return fail("drawLocked");
  const name = cleanName(a.name);
  if (!name) return fail("badName");
  const drawn = t.status === "active";
  const then = a.then ?? "redraw";
  if (!["redraw", "wait", "keep"].includes(then) || (drawn && then === "wait" && !t.invites)) return fail("badRequest");

  const known = club.players.find((p) => sameName(p.name, name));
  if (known && t.playerIds.includes(known.id)) return fail("duplicatePlayer");
  const into: Player = known ?? { id: env.newId(), name, createdAt: env.now() };
  const players = known ? club.players : [...club.players, into];

  let next = swapPlayer(t, a.playerId, into.id);
  if (t.invites) {
    // Their own link: the one who left can no longer answer with the old one.
    const taken = new Set(club.tournaments.flatMap((x) => Object.values(x.invites ?? {}).map((v) => v.token)));
    let token = newToken(env);
    while (taken.has(token)) token = newToken(env);
    const from = club.players.find((p) => p.id === a.playerId)?.name;
    const change: Change = { at: env.now(), field: "player", ...(from && { from }), to: into.name };
    next = {
      ...next,
      invites: { ...next.invites, [into.id]: { token } },
      changes: [...(t.changes ?? []), change].slice(-MAX_CHANGES),
    };
  }
  if (drawn && then !== "keep") {
    next = undrawn(next);
    if (then === "redraw") next = draw(next, env);
  }
  return { ok: true, club: replace({ ...club, players }, next), id: t.id };
}

/** The same tournament with one person in another's place, everywhere. */
function swapPlayer(t: Tournament, fromId: string, intoId: string): Tournament {
  const swap = (id: string) => (id === fromId ? intoId : id);
  const pair = (p: Pair): Pair => [swap(p[0]), swap(p[1])];
  return {
    ...t,
    invites: t.invites && Object.fromEntries(Object.entries(t.invites).map(([id, v]) => [swap(id), v])),
    playerIds: t.playerIds.map(swap),
    teams: t.teams?.map(pair),
    groups: t.groups?.map((g) => g.map(pair)),
    rounds: t.rounds.map((r) => ({
      ...r,
      byes: r.byes.map(swap),
      matches: r.matches.map((m) => ({ ...m, a: pair(m.a), b: pair(m.b) })),
    })),
  };
}

/** Makes the schedule and starts the tournament. */
function draw(t: Tournament, env: Env): Tournament {
  const out: Tournament = { ...t, status: "active", rounds: [], draws: (t.draws ?? 0) + 1 };
  const ids = t.playerIds;
  if (t.format === "teams") {
    out.rounds = teamsSchedule(t.teams ?? [], t.courts, env.rng, env.newId);
    out.plannedRounds = out.rounds.length;
  } else if (t.format === "groups") {
    const shape = { groups: t.groupCount ?? 1, qualifiers: t.qualifiers ?? 1, wildcards: t.wildcards };
    out.groups = drawGroups(t.teams ?? [], shape.groups, env.rng);
    out.rounds = groupsSchedule(out.groups, t.courts, env.rng, env.newId, t.groupGames);
    out.plannedRounds = out.rounds.length + knockoutRounds(shape);
  } else if (t.format === "knockout") {
    out.rounds = [firstKnockoutRound(t.teams ?? [], t.courts, env.rng, env.newId)];
    out.plannedRounds = Math.round(Math.log2(t.teams?.length ?? 1));
  } else if (t.format === "americano") {
    out.rounds = americanoSchedule(ids, t.courts, t.plannedRounds, env.rng, env.newId);
  } else {
    out.rounds = [mexicanoRound(shuffle(ids, env.rng), t.courts, [], env.rng, env.newId)];
  }
  return out;
}

/** Saves a changed tournament; if it was waiting and everyone has now said
    yes, the draw happens in the same save, unless the organiser makes it. */
function settle(club: Club, t: Tournament, env: Env): Result {
  const everyone = t.status === "pending" && drawsItself(t) && t.invites && t.playerIds.every((id) => t.invites?.[id]?.acceptedAt);
  return { ok: true, club: replace(club, everyone ? draw(t, env) : t), id: t.id };
}

const TOKEN_ALPHABET = "23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
export const INVITE_TOKEN_LENGTH = 12;

function newToken(env: Env): string {
  if (env.newToken) return env.newToken();
  let s = "";
  for (let i = 0; i < INVITE_TOKEN_LENGTH; i++) s += TOKEN_ALPHABET[Math.floor(env.rng() * TOKEN_ALPHABET.length)];
  return s;
}

/** Finds whose link a token is. */
export function findInvite(club: Club, token: string): { t: Tournament; playerId: string } | null {
  if (typeof token !== "string" || token.length < 8 || token.length > 40) return null;
  for (const t of club.tournaments) {
    for (const [playerId, inv] of Object.entries(t.invites ?? {})) if (inv.token === token) return { t, playerId };
  }
  return null;
}

function acceptInvite(club: Club, token: string, env: Env): Result {
  const found = findInvite(club, token);
  if (!found) return fail("notFound");
  const { t, playerId } = found;
  const inv = t.invites![playerId];
  // Saying yes twice keeps the first time. After a draw that didn't wait it
  // still tells the organiser who is coming; once it is over, it tells nothing.
  if (inv.acceptedAt || t.status === "finished") return { ok: true, club, id: t.id };
  return settle(club, { ...t, invites: { ...t.invites, [playerId]: { ...inv, acceptedAt: env.now() } } }, env);
}

/* Contacts. Phones keep digits, spaces and a leading +; a Portuguese number
   typed without the country code gets it, since the WhatsApp link needs it. */
export function cleanPhone(raw: unknown): string | null {
  if (raw === undefined || raw === null) return "";
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s) return "";
  if (!/^\+?[\d\s().-]{6,}$/.test(s)) return null;
  let digits = s.replace(/\D/g, "");
  if (!s.startsWith("+") && digits.startsWith("00")) digits = digits.slice(2);
  else if (!s.startsWith("+") && digits.length === 9 && /^[29]/.test(digits)) digits = "351" + digits;
  if (digits.length < 8 || digits.length > 15) return null;
  return "+" + digits;
}

export function cleanEmail(raw: unknown): string | null {
  if (raw === undefined || raw === null) return "";
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (!s) return "";
  if (s.length > LIMITS.maxEmailLength || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return null;
  return s;
}

function savePlayer(club: Club, a: Extract<Action, { type: "savePlayer" }>, env: Env): Result {
  const name = cleanName(a.name);
  if (!name) return fail("badName");
  const phone = cleanPhone(a.phone);
  if (phone === null) return fail("badPhone");
  const email = cleanEmail(a.email);
  if (email === null) return fail("badEmail");
  if (club.players.some((p) => p.id !== a.playerId && sameName(p.name, name))) return fail("nameTaken");
  const contacts = (p: Player): Player => {
    const out: Player = { ...p, name };
    if (phone) out.phone = phone;
    else delete out.phone;
    if (email) out.email = email;
    else delete out.email;
    return out;
  };
  if (a.playerId === undefined) {
    const p = contacts({ id: env.newId(), name, createdAt: env.now() });
    return { ok: true, club: { ...club, players: [...club.players, p] }, id: p.id };
  }
  if (!club.players.some((p) => p.id === a.playerId)) return fail("notFound");
  return {
    ok: true,
    club: { ...club, players: club.players.map((p) => (p.id === a.playerId ? contacts(p) : p)) },
    id: a.playerId,
  };
}

function defaultName(format: Format, iso: string): string {
  const label = { americano: "Americano", mexicano: "Mexicano", teams: "Equipas", groups: "Grupos", knockout: "Finais" }[format];
  // "Americano 29/09" — day/month reads the same in both languages here.
  return label + " " + iso.slice(8, 10) + "/" + iso.slice(5, 7);
}

function setScore(club: Club, a: Extract<Action, { type: "setScore" }>, env: Env): Result {
  const t = club.tournaments.find((x) => x.id === a.tournamentId);
  if (!t) return fail("notFound");
  const clearing = a.scoreA === null && a.scoreB === null;
  if (!clearing) {
    if (!isInt(a.scoreA) || !isInt(a.scoreB) || a.scoreA < 0 || a.scoreB < 0) return fail("badScore");
    if (t.scoring.kind === "points" && a.scoreA + a.scoreB !== t.scoring.total) {
      // Level in a knockout, one golden point more decides it: 13–12 out of 24.
      const extra = t.rounds.some((r) => r.ko && r.matches.some((m) => m.id === a.matchId));
      const golden = Math.abs(a.scoreA - a.scoreB) === 1 && a.scoreA + a.scoreB === t.scoring.total + 1;
      if (!extra || !golden) return fail("badScore");
    }
    if (t.scoring.kind === "games" && (a.scoreA > LIMITS.maxGames || a.scoreB > LIMITS.maxGames)) {
      return fail("badScore");
    }
  }
  const round = t.rounds.find((r) => r.matches.some((m) => m.id === a.matchId));
  if (!round) return fail("notFound");
  // A knockout match sends one pair through, so it cannot end level.
  if (round.ko && !clearing && a.scoreA === a.scoreB) return fail("needWinner");
  const rounds = t.rounds.map((r) => ({
    ...r,
    matches: r.matches.map((m) =>
      m.id === a.matchId
        ? clearing
          ? { ...m, scoreA: null, scoreB: null, scoredAt: undefined }
          : { ...m, scoreA: a.scoreA, scoreB: a.scoreB, scoredAt: env.now() }
        : m,
    ),
  }));
  // Scores stay editable after the end: fixing a typo should fix the ranking.
  // In a groups tournament it can also change who goes through.
  return { ok: true, club: replace(club, refreshBracket({ ...t, rounds }, env.newId)) };
}

function nextRound(club: Club, id: string, env: Env): Result {
  const t = club.tournaments.find((x) => x.id === id);
  if (!t || t.format !== "mexicano") return fail("notFound");
  if (t.status === "finished") return fail("finished");
  if (t.status === "pending") return fail("pending");
  const last = t.rounds[t.rounds.length - 1];
  if (last && !roundComplete(t, last.n)) return fail("roundIncomplete");
  if (t.rounds.length >= LIMITS.maxRounds) return fail("allRoundsPlayed");
  const ranked = standings(t).lines.map((l) => l.ids[0]);
  const round = mexicanoRound(ranked, t.courts, t.rounds, env.rng, env.newId);
  return {
    ok: true,
    club: replace(club, { ...t, rounds: [...t.rounds, round], plannedRounds: Math.max(t.plannedRounds, t.rounds.length + 1) }),
  };
}

function mergePlayers(club: Club, fromId: string, intoId: string): Result {
  if (typeof fromId !== "string" || typeof intoId !== "string" || fromId === intoId) return fail("badRequest");
  if (!club.players.some((p) => p.id === fromId) || !club.players.some((p) => p.id === intoId)) return fail("notFound");
  // One person cannot have played twice in the same tournament.
  if (club.tournaments.some((t) => t.playerIds.includes(fromId) && t.playerIds.includes(intoId))) {
    return fail("sameTournament");
  }
  const tournaments = club.tournaments.map((t) => (t.playerIds.includes(fromId) ? swapPlayer(t, fromId, intoId) : t));
  // The one kept takes over any contact it was missing.
  const from = club.players.find((p) => p.id === fromId)!;
  const players = club.players
    .filter((p) => p.id !== fromId)
    .map((p) => {
      if (p.id !== intoId) return p;
      const kept: Player = { ...p };
      const phone = p.phone ?? from.phone;
      const email = p.email ?? from.email;
      const photo = p.photo ?? from.photo;
      if (phone) kept.phone = phone;
      if (email) kept.email = email;
      if (photo) kept.photo = photo;
      return kept;
    });
  return { ok: true, club: { ...club, players, tournaments } };
}
