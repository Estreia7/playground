"use client";

import { useState } from "react";
import { usePadel } from "../ui/PadelProvider";
import { RenameSheet } from "../ui/RenameSheet";
import { BottomNav, LangToggle, Loading, Page, Place, TopBar } from "../ui/parts";
import { EmptyArt, IconPencil, IconTrophy, Medal } from "../ui/art";
import { TiltCard } from "../ui/TiltCard";
import { clubRanking, winRate, type RankingLine } from "../core/standings.ts";

export function RankingView() {
  const { club, t } = usePadel();
  const [open, setOpen] = useState<string | null>(null);
  const lines = club ? clubRanking(club) : [];

  return (
    <>
      <TopBar title={t("rank.title")} icon={<IconTrophy size={22} className="text-pd-accent" />} right={<LangToggle />} />
      <Page>
        {!club ? (
          <Loading />
        ) : lines.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-center">
            <EmptyArt kind="trophy" />
            <p className="mt-2 max-w-xs text-pd-muted">{t("rank.empty")}</p>
          </div>
        ) : (
          <>
          {lines.length >= 3 && <Podium lines={lines.slice(0, 3)} />}
          <div className="overflow-hidden rounded-2xl border border-pd-line bg-pd-card">
            <table className="w-full text-base">
              <thead className="bg-pd-card text-xs uppercase tracking-wider text-pd-muted">
                <tr>
                  <th className="w-10 py-2.5 pl-3 text-left font-semibold">#</th>
                  <th className="py-2.5 text-left font-semibold">{t("col.player")}</th>
                  <th className="w-9 py-2.5 text-center font-semibold">{t("col.tournaments")}</th>
                  <th className="w-9 py-2.5 text-center font-semibold" title={t("rank.titles")}>
                    <IconTrophy size={16} className="mx-auto" />
                    <span className="sr-only">{t("rank.titles")}</span>
                  </th>
                  <th className="w-12 py-2.5 text-center font-semibold">{t("col.winRate")}</th>
                  <th className="w-14 py-2.5 pr-3 text-right font-semibold text-pd-ink2">{t("col.points")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pd-line">
                {lines.map((l, i) => (
                  <Row key={l.playerId} line={l} place={i} open={open === l.playerId} onToggle={() => setOpen(open === l.playerId ? null : l.playerId)} />
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        <details className="mt-6 rounded-2xl border border-pd-line bg-pd-card p-4">
          <summary className="cursor-pointer text-base font-semibold text-pd-ink2">{t("rank.how")}</summary>
          <p className="mt-2 text-sm leading-relaxed text-pd-muted">{t("rank.howBody")}</p>
        </details>
      </Page>
      <BottomNav />
    </>
  );
}

function Row({ line: l, place, open, onToggle }: { line: RankingLine; place: number; open: boolean; onToggle: () => void }) {
  const { t, nameOf } = usePadel();
  const [renaming, setRenaming] = useState(false);
  const name = nameOf(l.playerId);

  return (
    <>
      <tr onClick={onToggle} className={`cursor-pointer active:bg-pd-sunken ${place < 3 ? "bg-pd-card" : ""}`} aria-expanded={open}>
        <td className="py-3 pl-3"><Place place={place + 1} size={24} /></td>
        <td className="py-3 pr-2 font-semibold leading-tight">{name}</td>
        <td className="py-3 text-center tabular-nums text-pd-muted">{l.tournaments}</td>
        <td className="py-3 text-center tabular-nums text-pd-muted">{l.titles || "·"}</td>
        <td className="py-3 text-center tabular-nums text-pd-muted">{Math.round(winRate(l) * 100)}</td>
        <td className="py-3 pr-3 text-right text-xl font-bold tabular-nums text-pd-accent">{l.points}</td>
      </tr>
      {open && (
        <tr className="bg-pd-card">
          <td colSpan={6} className="px-4 py-3">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div>
                <dt className="text-pd-muted">{t("rank.tournaments")}</dt>
                <dd className="text-base font-semibold">{l.tournaments}</dd>
              </div>
              <div>
                <dt className="text-pd-muted">{t("rank.titles")} · {t("rank.podiums")}</dt>
                <dd className="text-base font-semibold">
                  {l.titles} · {l.podiums}
                </dd>
              </div>
              <div>
                <dt className="text-pd-muted">{t("t.games")}</dt>
                <dd className="text-base font-semibold tabular-nums">
                  {t("rank.record", { won: l.won, lost: l.lost })}
                  {l.drawn > 0 && t("rank.drawn", { n: l.drawn })}
                </dd>
              </div>
              <div>
                <dt className="text-pd-muted">{t("rank.form")}</dt>
                <dd className="flex gap-1 text-base font-semibold tabular-nums">
                  {l.form.slice(0, 5).map((p, i) => (
                    <span key={i} className={`rounded-md px-1.5 ${p === 1 ? "bg-pd-ink text-pd-on-ink" : "bg-pd-sunken"}`}>
                      {p}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setRenaming(true);
              }}
              className="mt-3 min-h-11 rounded-xl bg-pd-sunken px-4 text-sm font-semibold"
            >
              <span className="inline-flex items-center gap-2"><IconPencil size={16} />{t("rank.rename")}</span>
            </button>
            {renaming && <RenameSheet playerId={l.playerId} onClose={() => setRenaming(false)} />}
          </td>
        </tr>
      )}
    </>
  );
}

/* The top three as cards standing at different heights. Each is a tilt card:
   under a thumb the medal, the name and the points sit at three depths and
   slide against each other. Second place stands to the left, as on a podium. */
function Podium({ lines }: { lines: RankingLine[] }) {
  const { nameOf } = usePadel();
  const order = [1, 0, 2]; // second, first, third — left to right
  return (
    <div className="mb-5 grid grid-cols-3 items-end gap-2">
      {order.map((i, col) => {
        const l = lines[i];
        const first = i === 0;
        return (
          <div key={l.playerId} className="pd-rise" style={{ ["--i" as string]: col }}>
            <TiltCard
              className="rounded-2xl"
              faceClassName={
                first
                  ? "rounded-2xl border border-pd-accent/40 bg-[linear-gradient(180deg,#edf2fe_0%,#ffffff_70%)]"
                  : "rounded-2xl border border-pd-line bg-pd-card"
              }
              max={first ? 11 : 9}
              lift={1.03}
            >
              <span className={`flex flex-col items-center px-2 text-center ${first ? "min-h-[156px] pt-5" : "min-h-[128px] pt-4"}`}>
                <span className="pd-z3 block">
                  <Medal place={(i + 1) as 1 | 2 | 3} size={first ? 46 : 36} />
                </span>
                <span className="pd-z2 mt-2 block w-full truncate text-sm font-bold leading-tight">{nameOf(l.playerId)}</span>
                <span className={`pd-z1 mt-auto block pb-3 font-bold tabular-nums text-pd-accent ${first ? "text-3xl" : "text-2xl"}`}>
                  {l.points}
                </span>
              </span>
            </TiltCard>
          </div>
        );
      })}
    </div>
  );
}
