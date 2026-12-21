"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { errorText, usePadel } from "../../ui/PadelProvider";
import { Loading, Page, Place, TopBar } from "../../ui/parts";
import { IconLive, IconShare, IconTrophy } from "../../ui/art";
import { SharePanel } from "../../share/SharePanel";
import { LiveSheet } from "../../live/LiveSheet";
import { average, diff, groupTable, isScored, progress, roundComplete, standings } from "../../core/standings.ts";
import { nextKnockout } from "../../core/groups.ts";
import { isPairFormat, type Match, type Round, type Tournament } from "../../core/types.ts";
import { groupName, koKey, roundTitle } from "../../ui/stage.ts";
import { ScoreSheet } from "./ScoreSheet";
import { PendingView } from "./PendingView";
import { WhenEditable } from "../../ui/When";

type Tab = "games" | "table";

export function TournamentView() {
  const { id } = useParams<{ id: string }>();
  const { club, t } = usePadel();
  const tournament = club?.tournaments.find((x) => x.id === id);

  if (!club) {
    return (
      <>
        <TopBar title={t("appName")} back="/padel" />
        <Page nav={false}>
          <Loading />
        </Page>
      </>
    );
  }
  if (!tournament) {
    return (
      <>
        <TopBar title={t("appName")} back="/padel" />
        <Page nav={false}>
          <p className="py-16 text-center text-pd-muted">{t("t.notFound")}</p>
        </Page>
      </>
    );
  }
  if (tournament.status === "pending") return <PendingView tournament={tournament} />;
  return <Loaded tournament={tournament} />;
}

/** The round to open on: the first one still missing a score. */
function firstOpenRound(x: Tournament): number {
  return x.rounds.find((r) => !r.matches.every(isScored))?.n ?? x.rounds[x.rounds.length - 1]?.n ?? 1;
}

function Loaded({ tournament: x }: { tournament: Tournament }) {
  const { t, act, nameOf } = usePadel();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("games");
  const [roundN, setRoundN] = useState(() => firstOpenRound(x));
  const [editing, setEditing] = useState<Match | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);
  const [showLive, setShowLive] = useState(false);
  const shareButton = useRef<HTMLButtonElement>(null);
  const pills = useRef<HTMLDivElement>(null);

  // Arriving from "create" opens the sheet straight away, then clears the flag so
  // a refresh does not open it again.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("share") === "1") {
      setSharing(true);
      url.searchParams.delete("share");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }, []);

  const round = x.rounds.find((r) => r.n === roundN) ?? x.rounds[0];
  const last = x.rounds[x.rounds.length - 1];
  const p = progress(x);
  const complete = p.scored === p.total;
  const finished = x.status === "finished";
  const canDraw = x.format === "mexicano" && !finished && !!last && roundComplete(x, last.n);
  // Mexicano can always draw another round, so "done" means the planned ones
  // are in; groups are done once the final is drawn and played.
  const readyToFinish =
    !finished &&
    complete &&
    (x.format !== "mexicano" || x.rounds.length >= x.plannedRounds) &&
    nextKnockout(x) === null;

  // Keep the selected round's pill in view as rounds are added or chosen.
  useEffect(() => {
    pills.current?.querySelector<HTMLElement>(`[data-round="${roundN}"]`)?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [roundN, x.rounds.length]);

  async function run(action: Parameters<typeof act>[0], after?: (id?: string) => void) {
    setBusy(true);
    setError("");
    const r = await act(action);
    setBusy(false);
    if (r.ok) after?.(r.id);
    else setError(errorText(t, r.error));
  }

  const champion = finished ? standings(x, nameOf).lines[0] : null;
  const totalRounds =
    x.format === "mexicano" || x.format === "groups" ? Math.max(x.plannedRounds, x.rounds.length) : x.rounds.length;
  const following = x.rounds.find((r) => r.n === round.n + 1);

  return (
    <>
      <TopBar
        title={x.name}
        back="/padel"
        right={
          <>
          <button
            type="button"
            onClick={() => setShowLive(true)}
            aria-label={t("live.title")}
            className={`relative flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-bold ${
              x.live?.on ? "border-pd-accent/50 text-pd-accent" : "border-pd-line text-pd-ink2"
            } active:bg-pd-sunken`}
          >
            <IconLive size={18} />
            <span className="hidden min-[400px]:inline">{t("live.button")}</span>
            {x.live?.on && <span className="pd-live-dot absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-pd-accent" aria-hidden />}
          </button>
          <button
            ref={shareButton}
            type="button"
            onClick={() => setSharing(true)}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-pd-ink px-3.5 text-sm font-bold text-pd-on-ink active:bg-pd-ink-press"
          >
            <IconShare size={18} />
            {t("share.button")}
          </button>
          </>
        }
      />
      {showLive && <LiveSheet tournament={x} onClose={() => setShowLive(false)} />}
      {sharing && (
        <SharePanel
          tournament={x}
          onClose={() => {
            setSharing(false);
            // Put focus back where it came from.
            window.setTimeout(() => shareButton.current?.focus(), 0);
          }}
        />
      )}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 border-b border-pd-line bg-pd-page/95 backdrop-blur">
        <div className="mx-auto max-w-xl px-4 py-2">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-pd-sunken p-1" role="tablist">
            {(["games", "table"] as const).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`min-h-11 rounded-lg text-base font-semibold ${tab === k ? "bg-pd-card text-pd-ink shadow-[0_1px_2px_rgba(22,24,29,0.08),0_2px_6px_-2px_rgba(22,24,29,0.1)]" : "text-pd-muted"}`}
              >
                {t(k === "games" ? "t.games" : "t.table")}
              </button>
            ))}
          </div>
          {tab === "games" && (
            <div ref={pills} className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              {x.rounds.map((r) => {
                const done = r.matches.every(isScored);
                const on = r.n === round.n;
                return (
                  <button
                    key={r.n}
                    data-round={r.n}
                    onClick={() => setRoundN(r.n)}
                    aria-pressed={on}
                    aria-label={r.ko ? t(koKey(r.ko)) : undefined}
                    className={`min-h-10 min-w-12 shrink-0 rounded-full px-3 text-base font-bold tabular-nums ${
                      on ? "bg-pd-ink text-pd-on-ink" : done ? "bg-pd-sunken text-pd-accent" : "bg-pd-card text-pd-muted"
                    }`}
                  >
                    {r.ko ? t(koKey(r.ko, ".short")) : r.n}
                    {done && !on ? " ✓" : ""}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Page nav={false}>
        {champion && (
          <div className="mb-4 rounded-2xl border border-pd-accent/40 bg-pd-accent/10 p-4 text-center">
            <p className="text-sm uppercase tracking-wider text-pd-accent">
              {t(champion.ids.length > 1 ? "t.champions" : "t.champion")}
            </p>
            <p className="mt-1 flex items-center justify-center gap-2 text-2xl font-bold text-pd-accent">
              <IconTrophy size={26} className="shrink-0" />
              <span className="min-w-0 truncate">{champion.ids.map(nameOf).join(" / ")}</span>
            </p>
          </div>
        )}

        {tab === "games" && !finished && (
          <div className="mb-4 rounded-2xl border border-pd-line bg-pd-card px-4 py-2">
            <WhenEditable tournament={x} />
          </div>
        )}

        {tab === "games" ? (
          <RoundView
            tournament={x}
            round={round}
            totalRounds={totalRounds}
            onEdit={setEditing}
          />
        ) : x.format === "groups" ? (
          <GroupsStandings tournament={x} />
        ) : (
          <StandingsTable tournament={x} />
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-pd-danger/10 px-4 py-3 text-pd-danger">
            {error}
          </p>
        )}

        {/* What to do next, in order of how likely it is. */}
        <div className="mt-6 space-y-3">
          {tab === "games" && round.matches.every(isScored) && round.n < last.n && (
            <button
              onClick={() => setRoundN(round.n + 1)}
              className="min-h-14 w-full rounded-2xl bg-pd-sunken text-lg font-bold active:bg-pd-line-strong"
            >
              {following?.ko ? t(`ko.goTo.${following.ko as 2 | 4 | 8}`) : t("t.nextRoundBtn", { n: round.n + 1 })} →
            </button>
          )}

          {canDraw && (tab === "table" || round.n === last.n) && (
            <div>
              <button
                disabled={busy}
                onClick={() => run({ type: "nextRound", tournamentId: x.id }, () => setRoundN(last.n + 1))}
                className="min-h-14 w-full rounded-2xl bg-pd-ink text-lg font-bold text-pd-on-ink active:bg-pd-ink-press disabled:opacity-50"
              >
                🎲 {t("t.generate", { n: last.n + 1 })}
              </button>
              <p className="mt-1.5 text-center text-sm text-pd-muted">{t("t.generateHint")}</p>
            </div>
          )}

          {readyToFinish && (
            <button
              disabled={busy}
              onClick={() => run({ type: "finish", tournamentId: x.id }, () => setTab("table"))}
              className="min-h-14 w-full rounded-2xl bg-pd-ink text-lg font-bold text-pd-on-ink active:bg-pd-ink-press disabled:opacity-50"
            >
              🏁 {t("t.finish")}
            </button>
          )}

          {finished && <p className="text-center text-sm text-pd-muted">{t("t.editAfter")}</p>}

          <div className="flex gap-3 pt-6">
            {finished ? (
              <button
                disabled={busy}
                onClick={() => run({ type: "reopen", tournamentId: x.id })}
                className="min-h-12 flex-1 rounded-xl border border-pd-line font-semibold text-pd-ink2"
              >
                {t("t.reopen")}
              </button>
            ) : (
              !readyToFinish && (
                <button
                  disabled={busy}
                  onClick={() => {
                    const missing = p.total - p.scored;
                    if (missing === 0 || window.confirm(t("t.confirmFinishEarly", { n: missing }))) {
                      run({ type: "finish", tournamentId: x.id }, () => setTab("table"));
                    }
                  }}
                  className="min-h-12 flex-1 rounded-xl border border-pd-line font-semibold text-pd-ink2"
                >
                  {t("t.finishEarly")}
                </button>
              )
            )}
            <button
              disabled={busy}
              onClick={() => {
                if (window.confirm(t("t.confirmDelete", { name: x.name }))) {
                  run({ type: "deleteTournament", tournamentId: x.id }, () => router.push("/padel"));
                }
              }}
              className="min-h-12 flex-1 rounded-xl border border-pd-danger/30 font-semibold text-pd-danger"
            >
              {t("t.delete")}
            </button>
          </div>
        </div>
      </Page>

      {editing && (
        <ScoreSheet
          tournament={x}
          match={editing}
          round={round}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function RoundView({
  tournament: x,
  round,
  totalRounds,
  onEdit,
}: {
  tournament: Tournament;
  round: Round;
  totalRounds: number;
  onEdit: (m: Match) => void;
}) {
  const { t, nameOf } = usePadel();
  return (
    <>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-pd-muted">
        {round.ko ? roundTitle(t, round) : t("t.roundOf", { n: round.n, total: totalRounds })}
      </h2>
      <ul className="space-y-3">
        {round.matches.map((m) => {
          const scored = isScored(m);
          const aWon = scored && (m.scoreA as number) > (m.scoreB as number);
          const bWon = scored && (m.scoreB as number) > (m.scoreA as number);
          const side = (ids: string[], score: number | null, won: boolean) => (
            <div className="flex items-center gap-3">
              <span className={`min-w-0 flex-1 text-lg leading-tight ${won ? "font-bold text-pd-ink" : scored ? "text-pd-muted" : "text-pd-ink"}`}>
                {ids.map(nameOf).join(" · ")}
              </span>
              <span
                className={`w-14 shrink-0 text-right text-3xl font-bold tabular-nums ${
                  won ? "text-pd-accent" : scored ? "text-pd-muted" : "text-pd-faint"
                }`}
              >
                {score ?? "–"}
              </span>
            </div>
          );
          return (
            <li key={m.id}>
              <button
                onClick={() => onEdit(m)}
                className={`block w-full rounded-2xl border p-4 text-left active:bg-pd-sunken ${
                  scored ? "border-pd-line bg-pd-card" : "border-pd-line-strong bg-pd-card"
                }`}
              >
                <p className="mb-2 flex justify-between text-xs font-semibold uppercase tracking-wider text-pd-muted">
                  <span>
                    {t("t.court", { n: m.court })}
                    {m.group !== undefined && <span className="text-pd-muted"> · {groupName(t, m.group)}</span>}
                  </span>
                  {!scored && <span className="normal-case tracking-normal text-pd-accent">{t("t.tapToScore")}</span>}
                </p>
                {side(m.a, m.scoreA, aWon)}
                <div className="my-2 h-px bg-pd-sunken" />
                {side(m.b, m.scoreB, bWon)}
              </button>
            </li>
          );
        })}
      </ul>
      {round.byes.length > 0 && (
        <p className="mt-4 rounded-xl bg-pd-card px-4 py-3 text-base text-pd-muted">
          <span aria-hidden>☕ </span>
          <span className="font-semibold text-pd-ink2">{t("t.resting")}:</span> {round.byes.map(nameOf).join(", ")}
        </p>
      )}
      {x.rounds.every((r) => r.matches.every(isScored)) && x.status === "active" && x.format !== "mexicano" && nextKnockout(x) === null && (
        <p className="mt-4 text-center text-sm text-pd-accent">{t("t.allScored")}</p>
      )}
    </>
  );
}

function StandingsTable({ tournament: x }: { tournament: Tournament }) {
  const { t, nameOf } = usePadel();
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
              {!teams && (
                <th className="w-16 py-2.5 pr-3 text-right font-semibold text-pd-ink2">
                  {t(byAverage ? "col.avg" : "col.points")}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-pd-line">
            {lines.map((l, i) => (
              <tr key={l.key} className={i < 3 && l.played > 0 ? "bg-pd-card" : ""}>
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
   marked, then the knockout as it stands — played, drawn, or still to come. */
function GroupsStandings({ tournament: x }: { tournament: Tournament }) {
  const { t, nameOf } = usePadel();
  const q = x.qualifiers ?? 0;
  const first = (x.groups?.length ?? 0) * q;
  const stages: number[] = [];
  for (let ko = first; ko >= 2; ko /= 2) stages.push(ko);
  const pair = (ids: readonly string[]) => ids.map(nameOf).join(" / ");

  return (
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
                    const through = i < q;
                    return (
                      <tr key={l.key} className={through ? "bg-pd-accent/[0.05]" : ""}>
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
        {q === 1 ? t("t.throughOne") : t("t.through", { q })} {t("legend.table")}
      </p>

      <h2 className="mb-2 mt-7 text-sm font-semibold uppercase tracking-wider text-pd-muted">{t("t.knockout")}</h2>
      <ol className="space-y-4">
        {stages.map((ko, i) => {
          const r = x.rounds.find((y) => y.ko === ko);
          return (
            <li key={ko}>
              <p className={`mb-1.5 text-base font-bold ${r ? "text-pd-accent" : "text-pd-muted"}`}>{t(koKey(ko))}</p>
              {r ? (
                <ul className="space-y-2">
                  {r.matches.map((m) => {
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
                <p className="rounded-xl border border-dashed border-pd-line px-4 py-3 text-sm text-pd-muted">
                  {i === 0 ? t("t.koWaitGroups") : t("t.koWaitPrev")}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {x.rounds.some((r) => r.ko === first) && !x.rounds.some((r) => r.ko && r.matches.some(isScored)) && (
        <p className="mt-3 text-sm text-pd-muted">{t("t.koHint")}</p>
      )}
    </>
  );
}
