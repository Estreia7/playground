"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { errorText, usePadel } from "../../ui/PadelProvider";
import { Loading, Page, TopBar, useWide } from "../../ui/parts";
import { IconLive, IconShare, IconTrophy } from "../../ui/art";
import { SharePanel } from "../../share/SharePanel";
import { DrawReveal } from "../../c/DrawReveal";
import { hasSeen, markSeen, organiserKey } from "../../c/seen.ts";
import { LiveSheet } from "../../live/LiveSheet";
import { average, diff, groupTable, isScored, progress, roundComplete, standings } from "../../core/standings.ts";
import { nextKnockout } from "../../core/groups.ts";
import { RulesFold } from "../../ui/Rules";
import { isKnockoutFormat, type Match, type Round, type Tournament } from "../../core/types.ts";
import { groupName, koKey, matchTitle, roundTitle } from "../../ui/stage.ts";
import { ScoreSheet } from "./ScoreSheet";
import { Confirmations } from "./Confirmations";
import { PairsBar } from "./PairsBar";
import { ReplaceSheet } from "./ReplaceSheet";
import { PendingView } from "./PendingView";
import { EditableDetails } from "../../ui/EditTournament";
import { GroupsStandings, StandingsTable } from "../../ui/StandingsTables";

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
  return <Loaded key={tournament.id + ":" + (tournament.draws ?? 0)} tournament={tournament} />;
}

/** The round to open on: the first one still missing a score. */
function firstOpenRound(x: Tournament): number {
  return x.rounds.find((r) => !r.matches.every(isScored))?.n ?? x.rounds[x.rounds.length - 1]?.n ?? 1;
}

function Loaded({ tournament: x }: { tournament: Tournament }) {
  const { t, act, nameOf, photoOf } = usePadel();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("games");
  const [roundN, setRoundN] = useState(() => firstOpenRound(x));
  const [editing, setEditing] = useState<Match | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const wide = useWide();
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
  // The ceremony, once per device, for a draw that waited for the players. One
  // made on the spot had its own scene on creation, and once there are scores
  // the draw is old news. Worked out while rendering, so the draw is never
  // glimpsed before its show.
  const drawKey = organiserKey(x);
  const [seen, setSeen] = useState(() => hasSeen(drawKey));
  const [replaying, setReplaying] = useState(false);
  const revealing = replaying || (!seen && (!!x.invites || (x.draws ?? 0) > 1) && x.status === "active" && p.scored === 0);
  const endReveal = useCallback(() => {
    markSeen(drawKey);
    setSeen(true);
    setReplaying(false);
  }, [drawKey]);
  const finished = x.status === "finished";
  const canDraw = x.format === "mexicano" && !finished && !!last && roundComplete(x, last.n);
  // Mexicano can always draw another round, so "done" means the planned ones
  // are in; groups are done once the final is drawn and played.
  const readyToFinish = !finished && complete && (x.format !== "mexicano" || x.rounds.length >= x.plannedRounds) && nextKnockout(x) === null;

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
  const totalRounds = x.format === "mexicano" || isKnockoutFormat(x.format) ? Math.max(x.plannedRounds, x.rounds.length) : x.rounds.length;
  const table =
    isKnockoutFormat(x.format) ? <GroupsStandings tournament={x} nameOf={nameOf} organiser /> : <StandingsTable tournament={x} nameOf={nameOf} />;
  const following = x.rounds.find((r) => r.n === round.n + 1);

  return (
    <>
      <div inert={revealing}>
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
        <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] lg:top-16 z-10 border-b border-pd-line bg-pd-page/95 backdrop-blur">
          <div className="mx-auto max-w-xl px-4 py-2 lg:max-w-6xl 2xl:max-w-[88rem] lg:px-8">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-pd-sunken p-1 lg:hidden" role="tablist">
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
            {(wide || tab === "games") && (
              <div ref={pills} className="-mx-4 mt-2 flex gap-2 lg:mx-0 lg:mt-0 lg:px-0 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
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
              <p className="text-sm uppercase tracking-wider text-pd-accent">{t(champion.ids.length > 1 ? "t.champions" : "t.champion")}</p>
              <p className="mt-1 flex items-center justify-center gap-2 text-2xl font-bold text-pd-accent">
                <IconTrophy size={26} className="shrink-0" />
                <span className="min-w-0 truncate">{champion.ids.map(nameOf).join(" / ")}</span>
              </p>
            </div>
          )}

          {/* On a computer the games and the table sit side by side. */}
          <div className="lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-8">
            <div>
              {(wide || tab === "games") && !finished && (
                <div className="mb-4 rounded-2xl border border-pd-line bg-pd-card px-4 py-2">
                  <EditableDetails tournament={x} />
                  <RulesFold tournament={x} />
                  {x.invites && (
                    <button
                      type="button"
                      onClick={() => setReplaying(true)}
                      className="-mx-2 min-h-11 rounded-xl px-2 text-sm font-semibold text-pd-accent active:bg-pd-sunken"
                    >
                      {t("reveal.again")}
                    </button>
                  )}
                </div>
              )}

              {(wide || tab === "games") && !finished && x.invites && <Confirmations tournament={x} />}
              {(wide || tab === "games") && (finished || !x.invites) && <PairsBar tournament={x} className="mb-4" />}

              {wide || tab === "games" ? <RoundView tournament={x} round={round} totalRounds={totalRounds} onEdit={setEditing} /> : table}

              {error && (
                <p role="alert" className="mt-4 rounded-xl bg-pd-danger/10 px-4 py-3 text-pd-danger">
                  {error}
                </p>
              )}

              {/* What to do next, in order of how likely it is. */}
              <div className="mt-6 space-y-3">
                {(wide || tab === "games") && round.matches.every(isScored) && round.n < last.n && (
                  <button
                    onClick={() => setRoundN(round.n + 1)}
                    className="min-h-14 w-full rounded-2xl bg-pd-sunken text-lg font-bold active:bg-pd-line-strong"
                  >
                    {following?.ko ? t(`ko.goTo.${following.ko as 2 | 4 | 8}`) : t("t.nextRoundBtn", { n: round.n + 1 })} →
                  </button>
                )}

                {canDraw && ((!wide && tab === "table") || round.n === last.n) && (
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

                {/* Until the first result, nothing is final. */}
                {!finished && p.scored === 0 && (
                  <div className="flex flex-wrap gap-3 pt-3">
                    <button
                      disabled={busy}
                      onClick={() => setReplacing(true)}
                      className="min-h-12 flex-1 whitespace-nowrap rounded-xl border border-pd-line bg-pd-card px-4 font-semibold active:bg-pd-sunken"
                    >
                      {t("replace.title")}
                    </button>
                    {x.invites && (
                      <button
                        disabled={busy}
                        onClick={() => window.confirm(t("undo.ask")) && run({ type: "undoDraw", tournamentId: x.id })}
                        className="min-h-12 flex-1 whitespace-nowrap rounded-xl border border-pd-line bg-pd-card px-4 font-semibold active:bg-pd-sunken"
                      >
                        {t("undo.button")}
                      </button>
                    )}
                  </div>
                )}

                <div className="flex gap-3 pt-3">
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
            </div>
            {wide && (
              <aside className="lg:sticky lg:top-40">
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-pd-muted">{t("t.table")}</h2>
                {table}
              </aside>
            )}
          </div>
        </Page>

        {replacing && <ReplaceSheet tournament={x} onClose={() => setReplacing(false)} />}
        {editing && <ScoreSheet tournament={x} match={editing} round={round} onClose={() => setEditing(null)} />}
      </div>
      {revealing && (
        <DrawReveal
          tournament={x}
          me={null}
          names={Object.fromEntries(x.playerIds.map((id) => [id, nameOf(id)]))}
          photos={Object.fromEntries(x.playerIds.flatMap((id) => (photoOf(id) ? [[id, photoOf(id)!]] : [])))}
          onDone={endReveal}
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
      <ul className={`space-y-3 ${round.matches.length > 1 ? "lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0" : ""}`}>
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
                <p className="mb-2 flex flex-wrap justify-between gap-x-3 text-xs font-semibold uppercase tracking-wider text-pd-muted">
                  <span>
                    {t("t.court", { n: m.court })}
                    {round.ko && round.matches.some((y) => y.place) && <span className="text-pd-ink2"> · {matchTitle(t, round, m)}</span>}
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
