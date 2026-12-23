"use client";

import { Choice, PlacementQuestion, Question } from "./Rules";
import { FormatHelp } from "./FormatHelp";
import { usePadel } from "./PadelProvider";
import { ordinal, throughText } from "./stage.ts";
import { groupPlan, groupSizes, throughTo, type GroupChoice, type GroupShape } from "../core/groups.ts";
import type { GroupGames, Placement } from "../core/types.ts";

/* How a groups tournament is set up: how many groups, how many matches in
   them, and what is played after. Every answer keeps only the choices that
   work with it, so nothing here can be refused later. */

export function GroupFields({
  pairs,
  choice,
  onChoice,
  placement,
  onPlacement,
}: {
  pairs: number;
  choice: GroupChoice;
  onChoice: (c: GroupChoice) => void;
  placement: Placement;
  onPlacement: (p: Placement) => void;
}) {
  const { t } = usePadel();
  const plan = groupPlan(pairs, choice);
  if (!plan) return null;
  const { shape, first } = plan;
  const sizes = groupSizes(pairs, shape.groups);
  const [big, small] = [sizes[0], sizes[sizes.length - 1]];

  const games = (g: GroupGames) => {
    if (typeof g === "number") return String(g);
    const each = g === "twice" ? 2 : 1;
    const [lo, hi] = [(small - 1) * each, (big - 1) * each];
    return t(`groups.games.${g}`, { n: lo === hi ? lo : t("groups.or", { a: lo, b: hi }) });
  };
  const after = (s: GroupShape) =>
    throughTo(s) > 2 ? throughText(t, s) : t(s.groups === 1 ? "groups.straightOne" : "groups.straight", { a: ordinal(t, 1), b: ordinal(t, 2) });

  return (
    <div className="space-y-5">
      <div>
        <Question title={t("groups.count")}>
          {plan.counts.map((g) => (
            <Choice key={g} on={g === shape.groups} onPick={() => onChoice({ ...choice, groups: g })}>
              <span className="block min-w-5 text-center tabular-nums">{g}</span>
            </Choice>
          ))}
        </Question>
        <p className="mt-2 text-sm text-pd-muted" role="status">
          {shape.groups === 1
            ? t("new.oneGroup", { n: big })
            : big === small
              ? t("new.groupsOf", { g: shape.groups, n: big })
              : t("new.groupsOfUneven", { g: shape.groups, a: small, b: big })}
        </p>
      </div>

      <Question title={t("groups.games")}>
        {plan.options.map((g) => (
          <Choice key={g} on={g === plan.games} onPick={() => onChoice({ ...choice, games: g })}>
            {games(g)}
          </Choice>
        ))}
      </Question>

      <div role="radiogroup" aria-label={t("groups.after")}>
        <p className="mb-2 text-base font-semibold">{t("groups.after")}</p>
        <div className="space-y-2">
          {plan.shapes.map((s) => {
            const f = throughTo(s) as 2 | 4 | 8;
            const on = f === first;
            const title = t(`groups.after.${f}`);
            return (
              <div key={f} className="relative">
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onChoice({ ...choice, groups: shape.groups, first: f })}
                  className={`block w-full rounded-2xl border p-4 pr-16 text-left ${on ? "border-pd-accent bg-pd-accent/10" : "border-pd-line bg-pd-card"}`}
                >
                  <span className={`block font-bold ${on ? "text-pd-accent" : ""}`}>{title}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-pd-muted">{after(s)}</span>
                </button>
                <FormatHelp format="groups" title={title} setup={{ pairs, shape: s, games: plan.games, placement }} />
              </div>
            );
          })}
        </div>
      </div>

      <PlacementQuestion first={first} pairs={pairs} value={placement} onPick={onPlacement} />
    </div>
  );
}
