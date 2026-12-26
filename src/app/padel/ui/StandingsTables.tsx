"use client";

import { usePadel } from "./PadelProvider";
import { Place } from "./parts";
import { feederNames, groupName, seedPlace, slotTitle, throughText } from "./stage.ts";
import { goingThrough, koSize } from "../core/groups.ts";
import { bracket, placementSlots } from "../core/live.ts";
import { average, diff, groupTable, isScored, standings } from "../core/standings.ts";
import { isPairFormat, type Tournament } from "../core/types.ts";

/* The tables, as the organiser and the players both see them. Names come in as
   a function because a player's page is never sent the club. */

interface Props {
  tournament: Tournament;
  nameOf: (id: string) => string;
  /** On a player's own page: the row to pick out. */
  me?: string;
}

const isMe = (ids: readonly string[], me?: string) => me !== undefined && ids.includes(me);

export function StandingsTable({ tournament: x, nameOf, me }: Props) {
  const { t } = usePadel();
  const { lines, byAverage } = standings(x, nameOf);
  const teams = isPairFormat(x.format);
  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-pd-line bg-pd-card">
        <table className="w-full text-base">
          <thead className="bg-pd-card text-xs uppercase tracking-wider text-pd-muted">
            <tr>
              <th className="w-10 py-2.5 pl-3 text-left font-semibold">#</th>
              <th className="py-2.5 text-left font-semibold">{t(teams ? "col.team" : "col.player")}</th>
              <th className="w-9 py-2.5 text-center font-semibold">{t("col.played")}</th>
              <th className="w-9 py-2.5 text-center font-semibold">{t("col.won")}</th>
              {teams && <th className="w-9 py-2.5 text-center font-semibold">{t("col.lost")}</th>}
              <th className="w-14 py-2.5 text-center font-semibold">{t("col.diff")}</th>
              {!teams && <th className="w-16 py-2.5 pr-3 text-right font-semibold text-pd-ink2">{t(byAverage ? "col.avg" : "col.points")}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-pd-line">
            {lines.map((l, i) => (
              <tr key={l.key} className={isMe(l.ids, me) ? "bg-pd-accent-soft" : ""}>
                <td className="py-3 pl-3">
                  {i < 3 && l.played > 0 ? (
                    <Place place={i + 1} size={24} />
                  ) : (
                    <span className="inline-flex h-6 w-6 items-center justify-center tabular-nums text-pd-muted">{i + 1}</span>
                  )}
                </td>
                <td className="py-3 pr-2 font-semibold leading-tight">{l.ids.map(nameOf).join(" / ")}</td>
                <td className="py-3 text-center tabular-nums text-pd-muted">{l.played}</td>
                <td className={`py-3 text-center tabular-nums ${teams ? "font-bold text-pd-accent" : "text-pd-muted"}`}>{l.won}</td>
                {teams && <td className="py-3 text-center tabular-nums text-pd-muted">{l.lost}</td>}
                <td className="py-3 text-center tabular-nums text-pd-muted">
                  {diff(l) > 0 ? "+" : ""}
                  {diff(l)}
                </td>
                {!teams && (
                  <td className="py-3 pr-3 text-right text-xl font-bold tabular-nums text-pd-accent">
                    {byAverage ? average(l).toFixed(1) : l.pointsFor}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-pd-muted">{t("legend.table")}</p>
      {byAverage && <p className="mt-2 text-sm text-pd-muted">{t("t.avgNote")}</p>}
    </>
  );
}

/* Groups + knockout: one small table per group, the pairs going through
   marked, then the knockout as it stands — played, drawn, or still to come.
   `part` shows only one of the two, the final phase without its heading. */
export function GroupsStandings({ tournament: x, nameOf, me, organiser = false, part }: Props & { organiser?: boolean; part?: "groups" | "final" }) {
  const { t } = usePadel();
  const on = goingThrough(x);
  const first = koSize(x);
  const grouped = x.format === "groups";
  // Each round's way to the final, then the matches for the other places.
  const places = placementSlots(x);
  const stages = bracket(x).flatMap((main) => {
    const ko = main[0].ko;
    const others = [...new Set(places.filter((s) => s.ko === ko).map((s) => s.place))];
    return [main, ...others.map((p) => places.filter((s) => s.ko === ko && s.place === p))];
  });
  const pair = (ids: readonly string[]) => ids.map(nameOf).join(" / ");

  return (
    <>
      {grouped && part !== "final" && (
        <>
          <div className="space-y-5">
            {(x.groups ?? []).map((_, g) => (
              <section key={g} aria-label={groupName(t, g)}>
                <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-pd-muted">{groupName(t, g)}</h2>
                <div className="overflow-hidden rounded-2xl border border-pd-line bg-pd-card">
                  <table className="w-full text-base">
                    <thead className="bg-pd-card text-xs uppercase tracking-wider text-pd-muted">
                      <tr>
                        <th className="w-10 py-2.5 pl-3 text-left font-semibold">#</th>
                        <th className="py-2.5 text-left font-semibold">{t("col.team")}</th>
                        <th className="w-9 py-2.5 text-center font-semibold">{t("col.played")}</th>
                        <th className="w-9 py-2.5 text-center font-semibold">{t("col.won")}</th>
                        <th className="w-9 py-2.5 text-center font-semibold">{t("col.lost")}</th>
                        <th className="w-14 py-2.5 pr-3 text-right font-semibold">{t("col.diff")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-pd-line">
                      {groupTable(x, g).map((l, i) => {
                        const through = on.has(l.key);
                        return (
                          <tr key={l.key} className={isMe(l.ids, me) ? "bg-pd-accent-soft" : through ? "bg-pd-accent/[0.05]" : ""}>
                            <td className="relative py-3 pl-3">
                              <span className={`tabular-nums ${through ? "font-bold text-pd-accent" : "text-pd-muted"}`}>{i + 1}</span>
                            </td>
                            <td className="py-3 pr-2 font-semibold leading-tight">{pair(l.ids)}</td>
                            <td className="py-3 text-center tabular-nums text-pd-muted">{l.played}</td>
                            <td className="py-3 text-center font-bold tabular-nums text-pd-accent">{l.won}</td>
                            <td className="py-3 text-center tabular-nums text-pd-muted">{l.lost}</td>
                            <td className="py-3 pr-3 text-right tabular-nums text-pd-muted">
                              {diff(l) > 0 ? "+" : ""}
                              {diff(l)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
          <p className="mt-2 text-xs text-pd-muted">
            <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-pd-accent align-middle" aria-hidden />
            {throughText(t, x)} {t("legend.table")}
          </p>
        </>
      )}

      {part === "groups" ? null : (
        <>
          {!part && (
            <h2 className={`mb-2 ${grouped ? "mt-7" : ""} text-sm font-semibold uppercase tracking-wider text-pd-muted`}>
              {t(grouped ? "t.knockout" : "share.bracket")}
            </h2>
          )}
          <ol className="space-y-4">
            {stages.map((slots, i) => {
              const { ko, place } = slots[0];
              const r = slots[0].match;
              return (
                <li key={`${ko}-${place ?? 1}`}>
                  <p className={`mb-1.5 text-base font-bold ${r ? "text-pd-accent" : "text-pd-muted"}`}>{slotTitle(t, ko, place)}</p>
                  {r ? (
                    <ul className="space-y-2">
                      {slots.map(({ match: m }) => {
                        if (!m) return null;
                        const won = isScored(m) ? ((m.scoreA as number) > (m.scoreB as number) ? "a" : "b") : null;
                        const side = (ids: readonly string[], score: number | null, win: boolean) => (
                          <div className="flex items-center gap-3">
                            <span className={`min-w-0 flex-1 truncate ${win ? "font-bold text-pd-ink" : won ? "text-pd-muted" : "text-pd-ink"}`}>
                              {pair(ids)}
                            </span>
                            <span className={`w-8 shrink-0 text-right text-lg font-bold tabular-nums ${win ? "text-pd-accent" : "text-pd-muted"}`}>
                              {score ?? "–"}
                            </span>
                          </div>
                        );
                        return (
                          <li key={m.id} className="space-y-1 rounded-xl border border-pd-line bg-pd-card px-4 py-3">
                            {side(m.a, m.scoreA, won === "a")}
                            {side(m.b, m.scoreB, won === "b")}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <ul className="space-y-2">
                      {slots.map((s) => (
                        <li key={s.index} className="space-y-1 rounded-xl border border-dashed border-pd-line px-4 py-3 text-sm text-pd-muted">
                          {feederNames(t, s, seedPlace).map((name, k) => (
                            <p key={k}>{name}</p>
                          ))}
                        </li>
                      ))}
                      {i === 0 && grouped && <li className="text-sm text-pd-muted">{t("t.koWaitGroups")}</li>}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
          {organiser && grouped && x.rounds.some((r) => r.ko === first) && !x.rounds.some((r) => r.ko && r.matches.some(isScored)) && (
            <p className="mt-3 text-sm text-pd-muted">{t("t.koHint")}</p>
          )}
        </>
      )}
    </>
  );
}
