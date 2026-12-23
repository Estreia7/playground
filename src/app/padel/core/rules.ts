import { throughTo } from "./groups.ts";
import { isKnockoutFormat, type Format, type Placement, type Rules, type Scoring, type Tournament } from "./types.ts";

/* What was agreed before playing: how long a match is, what settles a level
   one, and what happens at 40–40. It is there to be read — on the players'
   pages, on the TV — and never changes how a score is counted. That is
   `scoring`, which a match by points needs and the others leave free. */

export interface Play {
  scoring: Scoring;
  rules: Rules;
}

export const MINUTES = { min: 5, max: 120 } as const;
export const SET_GAMES = [4, 6, 9] as const;

/** Points when partners change, since the table adds them up; a set for pairs. */
export function defaultPlay(f: Format): Play {
  return f === "americano" || f === "mexicano"
    ? { scoring: { kind: "points", total: 24 }, rules: { play: "points" } }
    : { scoring: { kind: "games" }, rules: { play: "set", games: 6, tie: "tiebreak", deuce: "golden" } };
}

/** The ways to settle a level match, usual one first. A knockout needs a winner. */
export function tieOptions(play: Rules["play"], f: Format): NonNullable<Rules["tie"]>[] {
  if (play === "time") return isKnockoutFormat(f) ? ["tiebreak", "golden"] : ["tiebreak", "golden", "draw"];
  if (play === "set") return ["tiebreak", "game"];
  if (play === "sets") return ["supertb", "set"];
  return [];
}

/** Checked and rebuilt field by field, because it goes out on public pages.
    Null when it makes no sense for the format or the scoring. */
export function validRules(raw: unknown, f: Format, scoring: Scoring): Rules | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Rules>;
  if ((r.play === "points") !== (scoring.kind === "points")) return null;
  if (r.play === "points" || r.play === "free") return { play: r.play };
  if (r.play !== "time" && r.play !== "set" && r.play !== "sets") return null;
  if (!r.tie || !tieOptions(r.play, f).includes(r.tie)) return null;
  if (r.deuce !== "golden" && r.deuce !== "adv") return null;
  const base = { tie: r.tie, deuce: r.deuce };
  if (r.play === "time") {
    const m = r.minutes;
    if (typeof m !== "number" || !Number.isInteger(m) || m < MINUTES.min || m > MINUTES.max) return null;
    return { play: "time", minutes: m, ...base };
  }
  if (r.play === "set") {
    if (!SET_GAMES.some((g) => g === r.games)) return null;
    return { play: "set", games: r.games, ...base };
  }
  return { play: "sets", ...base };
}

/** Older tournaments only say how they are scored. */
export const rulesOf = (t: Pick<Tournament, "rules" | "scoring">): Rules => t.rules ?? { play: t.scoring.kind === "points" ? "points" : "free" };

/** The same rules in another format: a draw can't stand in a knockout. */
export function rulesFor(r: Rules, f: Format): Rules {
  const ties = tieOptions(r.play, f);
  return r.tie && !ties.includes(r.tie) ? { ...r, tie: ties[0] } : r;
}

export type RuleLabel = "match" | "tie" | "third" | "deuce" | "order" | "games" | "through" | "losers" | "places";
export interface RuleRow {
  label: RuleLabel;
  /** Which sentence, as in i18n's `rule.v.<value>`. */
  value: string;
  n?: number;
  /** "The top {n} of each group and the {m} best {p}rds". */
  m?: number;
  p?: number;
}

/** Pairs in the first knockout round, known before the draw: 0 without one. */
export function plannedKoSize(t: Pick<Tournament, "format" | "teams" | "groupCount" | "groups" | "qualifiers" | "wildcards">): number {
  if (t.format === "knockout") return t.teams?.length ?? 0;
  if (t.format !== "groups") return 0;
  return throughTo({ groups: t.groups?.length ?? t.groupCount ?? 0, qualifiers: t.qualifiers ?? 0, wildcards: t.wildcards });
}

/** The board, line by line. */
export function ruleRows(
  t: Pick<Tournament, "format" | "scoring" | "rules" | "placement" | "qualifiers" | "wildcards" | "groupGames" | "teams" | "groups" | "groupCount">,
): RuleRow[] {
  const r = rulesOf(t);
  const rows: RuleRow[] = [];
  const points = t.scoring.kind === "points" ? t.scoring.total : 0;
  const n = r.play === "points" ? points : r.play === "time" ? r.minutes : r.games;
  rows.push({ label: "match", value: r.play, n });
  if (r.tie) rows.push({ label: r.play === "sets" ? "third" : "tie", value: `${r.play}.${r.tie}`, n });
  else if (points && points % 2 === 0 && isKnockoutFormat(t.format)) rows.push({ label: "tie", value: "points.golden", n: points / 2 });
  if (r.deuce) rows.push({ label: "deuce", value: `deuce.${r.deuce}` });

  if (t.format === "groups") {
    const g = t.groupGames ?? "all";
    if (g !== "all") rows.push({ label: "games", value: g === "twice" ? "games.twice" : "games.n", n: g === "twice" ? 2 : g });
    const q = t.qualifiers ?? 2;
    const m = t.wildcards ?? 0;
    const value = (q === 1 ? "through.one" : "through.many") + (m ? (m === 1 ? ".best" : ".bests") : "");
    rows.push({ label: "through", value, n: q, ...(m > 0 && { m, p: q + 1 }) });
  } else if (t.format === "teams") rows.push({ label: "order", value: "order.wins" });
  else if (t.format !== "knockout")
    rows.push({ label: "order", value: r.play === "points" ? "order.points" : r.play === "sets" ? "order.sets" : "order.games" });
  const first = plannedKoSize(t);
  const placement = t.placement ?? "none";
  if (first >= 4 && (t.format === "knockout" || placement !== "none")) {
    rows.push({ label: "losers", value: `losers.${first === 4 && placement === "all" ? "third" : placement}` });
  }
  if (first === 2 && placement !== "none" && (t.teams?.length ?? 0) >= 4) rows.push({ label: "places", value: `places.${placement}` });
  return rows;
}

const PLACEMENTS: Placement[] = ["all", "third", "none"];
/** The choices that differ: with four pairs, third place already covers everyone.
    After groups (`pairs` in them) that go straight to the final, the other
    places can be played for as well. */
export function placementOptions(first: number, pairs = 0): Placement[] {
  if (first === 2) return pairs >= 6 ? PLACEMENTS : pairs >= 4 ? ["third", "none"] : [];
  return first < 4 ? [] : first === 4 ? ["all", "none"] : PLACEMENTS;
}
