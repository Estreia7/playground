"use client";

import { useMemo } from "react";
import { usePadel } from "./PadelProvider";
import { groupName, ordinal, seedName, slotTitle } from "./stage.ts";
import { exampleOf, type Setup } from "../core/example.ts";
import { goingThrough, opening } from "../core/groups.ts";
import { bracket, placementSlots } from "../core/live.ts";
import { diff, groupTable, standings, winnerOf, type Line } from "../core/standings.ts";
import { isPairFormat, type Format, type Match, type Pair, type Tournament } from "../core/types.ts";

/* The reference picture for a format: a small tournament already played, from
   the groups down to who finished where. */

export function Example({ format, setup }: { format: Format; setup?: Setup }) {
  const { t } = usePadel();
  const x = useMemo(() => exampleOf(format, setup), [format, setup]);

  // One letter a player while the alphabet lasts, then numbered pairs.
  const at = new Map(x.playerIds.map((id, i) => [id, i]));
  const letters = x.playerIds.length <= 26;
  const letter = (id: string) => String.fromCharCode(65 + at.get(id)!);
  const name = (ids: readonly string[]) =>
    letters
      ? ids.length === 1
        ? t("example.player", { a: letter(ids[0]) })
        : ids.map(letter).join(" + ")
      : t("new.team", { n: at.get(ids[0])! / 2 + 1 });

  const rounds = x.rounds.filter((r) => !r.ko);
  const last = standings(x).lines;

  return (
    <div className="space-y-4">
      <p className="text-sm leading-snug text-pd-muted">
        {letters ? t(isPairFormat(format) ? "example.keyPairs" : "example.keySolo") : t("example.keyNumbers")}
      </p>
      {format === "groups" && <Groups x={x} name={name} />}
      {format === "teams" && (
        <Stage title={t("example.everyone")}>
          <Cards>
            {rounds
              .flatMap((r) => r.matches)
              .map((m) => (
                <Game key={m.id} m={m} name={name} />
              ))}
          </Cards>
        </Stage>
      )}
      {!isPairFormat(format) &&
        rounds.map((r, i) => (
          <Stage key={r.n} title={t("t.round", { n: r.n })} note={t(`example.${format as "americano" | "mexicano"}.${i === 0 ? 1 : 2}`)}>
            <Cards>
              {r.matches.map((m) => (
                <Game key={m.id} m={m} name={(ids) => ids.map(letter).join(" + ")} />
              ))}
            </Cards>
          </Stage>
        ))}
      {(format === "groups" || format === "knockout") && <Knockout x={x} name={name} />}
      <Stage title={t(isPairFormat(format) ? "example.end" : "example.table")}>
        <ol className="grid grid-cols-2 gap-x-6 text-sm">
          {last.slice(0, 8).map((l, i) => (
            <li key={l.key} className="flex items-baseline gap-2 border-b border-pd-line py-1">
              <span className={`w-7 shrink-0 tabular-nums ${i === 0 ? "font-bold text-pd-accent" : "text-pd-muted"}`}>{ordinal(t, i + 1)}</span>
              <span className={`min-w-0 flex-1 truncate ${i === 0 ? "font-bold" : "font-semibold"}`}>{name(l.ids)}</span>
              {!isPairFormat(format) && <span className="tabular-nums text-pd-muted">{l.pointsFor}</span>}
            </li>
          ))}
        </ol>
      </Stage>
    </div>
  );
}

type Name = (ids: readonly string[]) => string;

function Stage({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-sm font-bold">{title}</h3>
      {note && <p className="text-xs leading-snug text-pd-muted">{note}</p>}
      <div className="mt-1.5">{children}</div>
    </section>
  );
}

const Cards = ({ children }: { children: React.ReactNode }) => <ul className="grid grid-cols-2 gap-2">{children}</ul>;

function Game({ m, name, from }: { m: Match; name: Name; from?: [string, string] }) {
  const w = winnerOf(m);
  const side = (ids: readonly string[], score: number | null, won: boolean, tag?: string) => (
    <p className={`flex items-baseline gap-2 ${won ? "font-bold text-pd-ink" : "text-pd-muted"}`}>
      <span className="min-w-0 flex-1 truncate">{name(ids)}</span>
      {tag && <span className="shrink-0 whitespace-nowrap text-xs font-normal text-pd-muted">{tag}</span>}
      <span className={`w-5 shrink-0 text-right tabular-nums ${won ? "text-pd-accent" : ""}`}>{score}</span>
    </p>
  );
  return (
    <li className="rounded-xl border border-pd-line bg-pd-card px-2.5 py-1.5 text-sm leading-6">
      {side(m.a, m.scoreA, w === "a", from?.[0])}
      {side(m.b, m.scoreB, w === "b", from?.[1])}
    </li>
  );
}

function Groups({ x, name }: { x: Tournament; name: Name }) {
  const { t } = usePadel();
  const on = goingThrough(x);
  const groups = x.groups ?? [];
  const row = (l: Line, i: number) => (
    <tr key={l.key} className={on.has(l.key) ? "bg-pd-accent/10 font-bold text-pd-ink" : "text-pd-muted"}>
      <td className="py-0.5 pl-2 tabular-nums">{i + 1}</td>
      <td className="truncate whitespace-nowrap py-0.5">{name(l.ids)}</td>
      <td className="py-0.5 text-center tabular-nums">{l.played}</td>
      <td className="py-0.5 text-center tabular-nums">{l.won}</td>
      <td className="py-0.5 pr-2 text-right tabular-nums">
        {diff(l) > 0 ? "+" : ""}
        {diff(l)}
      </td>
    </tr>
  );
  return (
    <Stage title={t("t.groupStage")} note={t("example.groups")}>
      <div className={`grid gap-2 ${groups.length > 1 ? "grid-cols-2" : ""}`}>
        {groups.map((_, g) => (
          <table key={g} className="w-full table-fixed overflow-hidden rounded-xl border border-pd-line bg-pd-card text-sm">
            <colgroup>
              <col className="w-6" />
              <col />
              <col className="w-6" />
              <col className="w-6" />
              <col className="w-9" />
            </colgroup>
            <thead className="text-xs text-pd-muted">
              <tr>
                <th colSpan={2} className="py-1 pl-2 text-left font-bold text-pd-ink">
                  {groupName(t, g)}
                </th>
                <th className="font-semibold">{t("col.played")}</th>
                <th className="font-semibold">{t("col.won")}</th>
                <th className="pr-2 text-right font-semibold">{t("col.diff")}</th>
              </tr>
            </thead>
            <tbody>{groupTable(x, g).map(row)}</tbody>
          </table>
        ))}
      </div>
    </Stage>
  );
}

function Knockout({ x, name }: { x: Tournament; name: Name }) {
  const { t } = usePadel();
  // Where each pair came from, for the first matches after the groups.
  const from = new Map<string, string>();
  if (x.format === "groups") for (const s of opening(x).flatMap((o) => o.matches.flat())) if (s.holder) from.set(s.holder.join("|"), seedName(t, s));
  const places = placementSlots(x);
  return bracket(x).map((main, i) => {
    const ko = main[0].ko;
    const beside = places.filter((s) => s.ko === ko);
    const tags = (m: Match): [string, string] | undefined => {
      const tag = (p: Pair) => from.get(p.join("|")) ?? "";
      return i === 0 && x.format === "groups" ? [tag(m.a), tag(m.b)] : undefined;
    };
    const stages = [main, ...[...new Set(beside.map((s) => s.place))].map((p) => beside.filter((s) => s.place === p))];
    // Finals hold one match each, so two of them share a line.
    return (
      <div key={ko} className={ko === 2 && stages.length > 1 ? "grid grid-cols-2 gap-x-2 gap-y-3" : "space-y-3"}>
        {stages.map((slots) => (
          <Stage key={slots[0].place ?? 1} title={slotTitle(t, ko, slots[0].place)}>
            <ul className={`grid gap-2 ${ko === 2 ? "" : "grid-cols-2"}`}>
              {slots.map(({ match }) => match && <Game key={match.id} m={match} name={name} from={tags(match)} />)}
            </ul>
          </Stage>
        ))}
      </div>
    );
  });
}
