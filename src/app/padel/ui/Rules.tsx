"use client";

import { Stepper } from "./parts";
import { usePadel } from "./PadelProvider";
import type { Key } from "./i18n.ts";
import { ordinal } from "./stage.ts";
import { MINUTES, SET_GAMES, placementOptions, ruleRows, tieOptions, type Play, type RuleRow } from "../core/rules.ts";
import { LIMITS, type Format, type Placement, type Rules, type Tournament } from "../core/types.ts";

/* The rules: read as a short board, and chosen in a few taps. */

export function useRuleRows() {
  const { t } = usePadel();
  const say = (r: RuleRow) => t(`rule.v.${r.value}` as Key, { n: r.n ?? 0, m: r.m ?? 0, p: r.p ?? 0, place: ordinal(t, r.p ?? 0) });
  return (x: Parameters<typeof ruleRows>[0]) => ruleRows(x).map((r) => ({ key: r.label, label: t(`rule.${r.label}`), value: say(r) }));
}

export function RulesBoard({ tournament: x }: { tournament: Tournament }) {
  const rows = useRuleRows()(x);
  return (
    <dl className="divide-y divide-pd-line">
      {rows.map((r) => (
        <div key={r.key} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-2.5">
          <dt className="text-sm leading-6 text-pd-muted">{r.label}</dt>
          <dd className="font-semibold leading-6">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** For the organiser: one line that opens into the board. */
export function RulesFold({ tournament: x }: { tournament: Tournament }) {
  const { t } = usePadel();
  const first = useRuleRows()(x)[0];
  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 truncate">
          <span className="text-pd-muted">{t("rules.title")}: </span>
          <span className="font-semibold">{first.value}</span>
        </span>
        <span className="shrink-0 font-semibold text-pd-accent">
          <span className="group-open:hidden">{t("rules.see")}</span>
          <span className="hidden group-open:inline">{t("rules.hide")}</span>
        </span>
      </summary>
      <RulesBoard tournament={x} />
    </details>
  );
}

const POINTS = [16, 21, 24, 32];
const TIMES = [15, 20, 25, 30];
const PLAYS: Exclude<Rules["play"], "free">[] = ["time", "set", "sets", "points"];

export function Choice({ on, onPick, children }: { on: boolean; onPick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      className={`min-h-11 rounded-xl border px-4 py-2 text-left font-semibold leading-snug ${
        on ? "border-pd-accent bg-pd-accent/10 text-pd-accent" : "border-pd-line bg-pd-card text-pd-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function Question({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="radiogroup" aria-label={title}>
      <p className="mb-2 text-base font-semibold">{title}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** Whether the places below the final are played for. After groups that go
    straight to the final it is asked of everyone, not only who lost. */
export function PlacementQuestion({
  first,
  pairs = 0,
  value,
  onPick,
}: {
  /** Pairs in the first knockout round. */
  first: number;
  /** Pairs in the groups, 0 without them. */
  pairs?: number;
  value?: Placement;
  onPick: (p: Placement) => void;
}) {
  const { t } = usePadel();
  const options = placementOptions(first, pairs);
  if (options.length === 0) return null;
  // With four pairs, playing for third is already playing for every place.
  const same = { all: "third", third: "all", none: "none" } as const;
  const now = value ?? "none";
  const chosen = options.includes(now) ? now : same[now];
  const straight = first === 2;
  return (
    <Question title={t(straight ? "groups.places" : "rules.losers")}>
      {options.map((p) => (
        <Choice key={p} on={chosen === p} onPick={() => onPick(p)}>
          {t(straight ? `groups.places.${p}` : first === 4 && p === "all" ? "rules.losers.third" : `rules.losers.${p}`)}
        </Choice>
      ))}
    </Question>
  );
}

export function RulesFields({
  format,
  play,
  onPlay,
  placement,
  onPlacement,
  bracketSize = 0,
  groupPairs = 0,
}: {
  format: Format;
  play: Play;
  onPlay: (p: Play) => void;
  placement?: Placement;
  onPlacement?: (p: Placement) => void;
  /** Pairs in the first knockout round, 0 without one. */
  bracketSize?: number;
  /** Pairs in the groups before it, 0 without them. */
  groupPairs?: number;
}) {
  const { t } = usePadel();
  const { rules: r, scoring } = play;
  const total = scoring.kind === "points" ? scoring.total : 24;
  const set = (rules: Rules) => onPlay({ scoring: { kind: "games" }, rules });
  const points = (n: number) => onPlay({ scoring: { kind: "points", total: n }, rules: { play: "points" } });

  function pick(p: (typeof PLAYS)[number]) {
    if (p === "points") return points(total);
    const base = { tie: tieOptions(p, format)[0], deuce: r.deuce ?? "golden" } as const;
    set({ play: p, ...(p === "time" && { minutes: 20 }), ...(p === "set" && { games: 6 }), ...base });
  }

  const ties = tieOptions(r.play, format);

  return (
    <div className="space-y-5">
      <Question title={t("rules.play")}>
        {PLAYS.map((p) => (
          <Choice key={p} on={r.play === p} onPick={() => r.play !== p && pick(p)}>
            {t(`rules.play.${p}`)}
          </Choice>
        ))}
      </Question>

      {r.play === "time" && (
        <Question title={t("rules.minutes")}>
          {TIMES.map((n) => (
            <Choice key={n} on={r.minutes === n} onPick={() => set({ ...r, minutes: n })}>
              {n}
            </Choice>
          ))}
          <Stepper
            label={t("rules.minutes")}
            value={r.minutes ?? 20}
            min={MINUTES.min}
            max={MINUTES.max}
            onChange={(n) => set({ ...r, minutes: n })}
          />
        </Question>
      )}
      {r.play === "set" && (
        <Question title={t("rules.games")}>
          {SET_GAMES.map((n) => (
            <Choice key={n} on={r.games === n} onPick={() => set({ ...r, games: n })}>
              {t("rules.gamesN", { n })}
            </Choice>
          ))}
        </Question>
      )}
      {r.play === "points" && (
        <div>
          <Question title={t("rules.points")}>
            {POINTS.map((n) => (
              <Choice key={n} on={total === n} onPick={() => points(n)}>
                {n}
              </Choice>
            ))}
            <Stepper label={t("rules.points")} value={total} min={LIMITS.minPointsTotal} max={LIMITS.maxPointsTotal} onChange={points} />
          </Question>
          <p className="mt-2 text-sm text-pd-muted">{t("new.pointsDesc", { n: total })}</p>
        </div>
      )}

      {ties.length > 0 && (
        <Question title={t(r.play === "sets" ? "rules.third" : r.play === "set" ? "rules.tieSet" : "rules.tie", { n: r.games ?? 0 })}>
          {ties.map((x) => (
            <Choice key={x} on={r.tie === x} onPick={() => set({ ...r, tie: x })}>
              {t(`rules.tie.${x}`)}
            </Choice>
          ))}
        </Question>
      )}
      {r.deuce && (
        <Question title={t("rules.deuce")}>
          {(["golden", "adv"] as const).map((d) => (
            <Choice key={d} on={r.deuce === d} onPick={() => set({ ...r, deuce: d })}>
              {t(`rule.v.deuce.${d}`)}
            </Choice>
          ))}
        </Question>
      )}
      {onPlacement && <PlacementQuestion first={bracketSize} pairs={groupPairs} value={placement} onPick={onPlacement} />}
    </div>
  );
}
