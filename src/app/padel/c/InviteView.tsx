"use client";

import { useCallback, useEffect, useState } from "react";
import { usePadel } from "../ui/PadelProvider";
import { LangToggle, Section, useWide } from "../ui/parts";
import { IconCheck, IconClock, LogoTile } from "../ui/art";
import { WinnersCard } from "../ui/WinnersCard";
import { winnersOf } from "../core/standings.ts";
import { GroupsStandings, StandingsTable } from "../ui/StandingsTables";
import { ChangeAlert, ChangeLog } from "./Changes";
import { Fold, Folds } from "./Fold";
import { HowToPlay, NextMatch, Record, Standing, Ticket, TicketActions, type Ok } from "./PlayerCards";
import { DrawReveal } from "./DrawReveal";
import { hasSeen, markSeen, playerKey } from "./seen.ts";
import { Avatar } from "../ui/Avatar";
import { MyPhoto } from "./MyPhoto";
import { groupName, matchTitle, roundTitle } from "../ui/stage.ts";
import { isScored } from "../core/standings.ts";
import type { InviteSnapshot } from "../core/invite.ts";
import { drawsItself, isPairFormat, type Match, type Round } from "../core/types.ts";

/* A player's invite. Before the draw: who is invited, who has said yes, and
   the button to say yes. After it: their next match, their matches and the
   table. The rest (final phase, every match, rules, record, changes) is folded
   into lines that say the gist and open. It all updates live, so the page left
   open in a pocket turns into the draw by itself. */

export function InviteView({ token }: { token: string }) {
  const { t } = usePadel();
  const [snap, setSnap] = useState<InviteSnapshot | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let source: EventSource | null = null;
    let poll: number | undefined;
    const load = () =>
      fetch(`/api/padel/invite/${encodeURIComponent(token)}`, { cache: "no-store" })
        .then((r) => r.json() as Promise<InviteSnapshot>)
        .then(setSnap)
        .catch(() => setFailed(true));
    if (typeof EventSource === "undefined") {
      load();
      poll = window.setInterval(load, 5000);
    } else {
      source = new EventSource(`/api/padel/invite/${encodeURIComponent(token)}/stream`);
      source.onmessage = (e) => {
        try {
          setSnap(JSON.parse(e.data) as InviteSnapshot);
          setFailed(false);
        } catch {
          // half a message; the next one is whole
        }
      };
      source.onerror = () => {
        // The browser reconnects by itself; only say so if nothing ever came.
        setSnap((s) => {
          if (!s) setFailed(true);
          return s;
        });
      };
    }
    return () => {
      source?.close();
      window.clearInterval(poll);
    };
  }, [token]);

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-16 lg:max-w-[96rem] lg:px-8">
      <header className="flex items-center gap-3 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <LogoTile size={36} />
        <span className="flex-1 text-lg font-bold tracking-tight">{t("appName")}</span>
        <LangToggle />
      </header>
      {!snap ? (
        <p className="py-20 text-center text-pd-muted">{failed ? t("error.load") : t("loading")}</p>
      ) : snap.state === "missing" ? (
        <div className="py-20 text-center">
          <h1 className="text-2xl font-bold">{t("invite.missing")}</h1>
          <p className="mt-2 text-pd-muted">{t("invite.missingHint")}</p>
        </div>
      ) : (
        <Invite snap={snap} token={token} onSnap={setSnap} />
      )}
    </div>
  );
}

function Invite({ snap, token, onSnap }: { snap: Ok; token: string; onSnap: (s: InviteSnapshot) => void }) {
  const { t, lang } = usePadel();
  const wide = useWide();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const x = snap.tournament;
  const name = (id: string) => snap.names[id] ?? "?";
  const me = snap.me;
  const mine = snap.confirmed[me];
  const done = Object.values(snap.confirmed).filter(Boolean).length;
  const total = x.playerIds.length;
  const drawn = x.status !== "pending";
  // Worked out while rendering, so the draw is never glimpsed before its show.
  // By draw: a tournament drawn again while the page is open plays again.
  const drawKey = playerKey(token, x);
  const [watched, setWatched] = useState("");
  const [replaying, setReplaying] = useState(false);
  const revealing = x.status === "active" && (replaying || (watched !== drawKey && !hasSeen(drawKey)));
  const endReveal = useCallback(() => {
    markSeen(drawKey);
    setWatched(drawKey);
    setReplaying(false);
  }, [drawKey]);
  const pairs = isPairFormat(x.format);
  const when = (iso: string) =>
    new Date(iso).toLocaleString(lang === "pt" ? "pt-PT" : "en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  const shortWhen = (iso: string) =>
    new Date(iso).toLocaleString(lang === "pt" ? "pt-PT" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  async function accept() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/padel/invite/${encodeURIComponent(token)}`, { method: "POST" });
      if (!res.ok) throw new Error();
      onSnap((await res.json()) as InviteSnapshot);
    } catch {
      setError(t("err.network"));
    }
    setBusy(false);
  }

  // Two to a row, so sixteen players still fit on a phone's screen or so.
  const person = (id: string) => {
    const at = snap.confirmed[id];
    return (
      <li key={id} className={`flex min-w-0 items-center gap-2.5 px-3 py-2.5 last:odd:col-span-2 ${id === me ? "bg-pd-accent-soft" : "bg-pd-card"}`}>
        <span className="relative shrink-0" aria-hidden>
          <Avatar name={name(id)} photo={snap.photos[id]} size={36} />
          <span
            className={`absolute -bottom-1 -right-1 flex h-[1.125rem] w-[1.125rem] items-center justify-center rounded-full border-2 border-pd-card text-white ${at ? "bg-pd-good" : "bg-pd-faint"}`}
          >
            {at ? <IconCheck size={9} /> : <IconClock size={9} />}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block break-words text-[0.9375rem] font-semibold leading-tight ${id === me ? "text-pd-accent" : ""}`}>
            {name(id)}
            {id === me && <span className="font-normal"> {t("invite.you")}</span>}
          </span>
          <span className={`block text-xs leading-snug ${at ? "text-pd-good" : "text-pd-muted"}`}>
            {at ? (
              <>
                <span className="sr-only">{t("invite.confirmedCount")} </span>
                {shortWhen(at)}
              </>
            ) : (
              t("invite.waitingShort")
            )}
          </span>
        </span>
      </li>
    );
  };
  const grid = "grid grid-cols-2 gap-px bg-pd-line";
  const winners = winnersOf(x);
  const straight = x.format === "knockout";
  const koDrawn = x.rounds.some((r) => r.ko);
  const all = x.rounds.flatMap((r) => r.matches);

  return (
    <>
      {revealing && <DrawReveal key={drawKey} tournament={x} me={me} names={snap.names} photos={snap.photos} onDone={endReveal} />}
      <main inert={revealing}>
        <ChangeAlert tournament={x} token={token} />
        <div className="grid gap-x-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start xl:grid-cols-[22rem_minmax(0,1fr)_minmax(0,1fr)] 2xl:gap-x-8">
          <section className="mb-6 overflow-hidden rounded-3xl border border-pd-line bg-[linear-gradient(180deg,#edf2fe_0%,#ffffff_75%)] p-4 sm:p-5 lg:sticky lg:top-6 lg:row-span-2 xl:row-span-1">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-balance break-words text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{x.name}</h1>
                <p className="mt-1 leading-snug text-pd-ink2">
                  {t(x.status === "finished" ? "me.greetDone" : drawn ? "me.greetDrawn" : "me.greet", { name: name(me).split(" ")[0] })}
                </p>
              </div>
              <MyPhoto snap={snap} token={token} onSnap={onSnap} />
            </div>
            <Ticket tournament={x} />

            {x.status !== "finished" &&
              (!drawn || !mine) &&
              (mine ? (
                <p className="mt-3 flex items-center gap-2 rounded-xl bg-pd-good/10 px-3 py-2.5 text-sm font-semibold text-pd-good">
                  <IconCheck size={18} className="shrink-0" />
                  {t("invite.youConfirmed", { when: when(mine) })}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={accept}
                  disabled={busy}
                  className="mt-3 min-h-14 w-full rounded-2xl bg-pd-accent text-lg font-bold text-white shadow-[0_10px_24px_-12px_rgba(53,99,233,0.9)] active:brightness-95 disabled:opacity-60"
                >
                  {busy ? t("invite.confirming") : t("invite.accept")}
                </button>
              ))}
            {error && (
              <p role="alert" className="mt-3 text-sm text-pd-danger">
                {error}
              </p>
            )}
            <TicketActions snap={snap} token={token} onReplay={x.status === "active" ? () => setReplaying(true) : undefined} />
          </section>

          <div className="min-w-0">
            {drawn ? (
              <>
                {winners && <WinnersCard names={winners.map(name)} photo={x.winnersPhoto} className="mb-6" />}
                <Standing snap={snap} />
                {x.status === "active" && <NextMatch snap={snap} />}
                <MyGames snap={snap} />
              </>
            ) : (
              <Section
                title={pairs ? t("invite.pairs") : t("invite.players")}
                aside={
                  <>
                    <b className="font-bold tabular-nums text-pd-ink">
                      {done}/{total}
                    </b>{" "}
                    {t("invite.confirmedCount")}
                  </>
                }
              >
                <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-pd-line" aria-hidden="true">
                  <div className="pd-bar h-full rounded-full bg-pd-accent" style={{ width: `${(done / total) * 100}%` }} />
                </div>
                {pairs ? (
                  <ol className="space-y-2">
                    {(x.teams ?? []).map((pair, i) => (
                      <li
                        key={pair.join()}
                        className="flex overflow-hidden rounded-2xl border border-pd-line bg-pd-card"
                        aria-label={t("new.team", { n: i + 1 })}
                      >
                        <span
                          className="flex w-7 shrink-0 items-center justify-center border-r border-pd-line bg-pd-sunken/60 text-sm font-bold tabular-nums text-pd-muted"
                          aria-hidden="true"
                        >
                          {i + 1}
                        </span>
                        <ul className={`min-w-0 flex-1 ${grid}`}>{pair.map(person)}</ul>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <ul className={`overflow-hidden rounded-2xl border border-pd-line ${grid}`}>{x.playerIds.map(person)}</ul>
                )}
                <p className="mt-3 text-sm leading-snug text-pd-muted">{t(drawsItself(x) ? "invite.how" : "invite.howPairs")}</p>
              </Section>
            )}
          </div>

          <div className="min-w-0">
            {drawn &&
              (straight ? (
                <Section title={t("share.bracket")}>
                  <GroupsStandings tournament={x} nameOf={name} me={me} part="final" />
                </Section>
              ) : x.format === "groups" ? (
                <div className="mb-6">
                  <GroupsStandings tournament={x} nameOf={name} me={me} part="groups" />
                </div>
              ) : (
                <Section title={t("t.table")}>
                  <StandingsTable tournament={x} nameOf={name} me={me} />
                </Section>
              ))}
            <Folds>
              {drawn && x.format === "groups" && (
                // Opens by itself once its matches are drawn: then it is the news.
                <Fold key={String(koDrawn)} title={t("t.knockout")} hint={t("me.afterGroups")} open={koDrawn}>
                  <GroupsStandings tournament={x} nameOf={name} me={me} part="final" />
                </Fold>
              )}
              {drawn && (
                <Fold title={t("invite.allGames")} hint={t("live.progress", { scored: all.filter(isScored).length, total: all.length })}>
                  <AllGames snap={snap} />
                </Fold>
              )}
              <HowToPlay tournament={x} open={wide && !drawn} />
              <Record snap={snap} />
              <ChangeLog tournament={x} />
            </Folds>
          </div>
        </div>
      </main>
    </>
  );
}

/** The player's own matches, a line or two each: who against, and how it went. */
function MyGames({ snap }: { snap: Ok }) {
  const { t } = usePadel();
  const { tournament: x, me } = snap;
  const names = (ids: readonly string[]) => ids.map((id) => snap.names[id] ?? "?").join(" / ");
  const pairs = isPairFormat(x.format);
  const games = x.rounds.flatMap((r) => r.matches.filter((m) => m.a.includes(me) || m.b.includes(me)).map((m) => ({ m, r })));
  if (!games.length) return null;
  const partner = (m: Match) => (m.a.includes(me) ? m.a : m.b).filter((id) => id !== me);
  return (
    <Section title={t("invite.yourGames")} aside={pairs ? t("me.withPartner", { name: names(partner(games[0].m)) }) : undefined}>
      <ul className="divide-y divide-pd-line overflow-hidden rounded-2xl border border-pd-line bg-pd-card">
        {games.map(({ m, r }) => {
          const home = m.a.includes(me);
          const [own, other] = home ? [m.scoreA, m.scoreB] : [m.scoreB, m.scoreA];
          const won = isScored(m) && (own as number) > (other as number);
          return (
            <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-pd-muted">
                  {matchTitle(t, r, m)}, {t("t.court", { n: m.court })}
                  {!pairs && <>, {t("me.withPartner", { name: names(partner(m)) })}</>}
                </p>
                <p className="font-semibold leading-snug">
                  <span className="font-normal text-pd-muted">{t("me.versus")}</span> {names(home ? m.b : m.a)}
                </p>
              </div>
              <span className={`shrink-0 text-xl font-bold tabular-nums ${won ? "text-pd-accent" : isScored(m) ? "text-pd-ink2" : "text-pd-faint"}`}>
                {isScored(m) ? `${own}–${other}` : "–"}
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/** Every match, round by round. */
function AllGames({ snap }: { snap: Ok }) {
  const { t } = usePadel();
  const x = snap.tournament;
  const name = (id: string) => snap.names[id] ?? "?";
  const match = (m: Match, r: Round) => {
    const scored = isScored(m);
    const line = (ids: readonly string[], score: number | null, won: boolean) => (
      <div className="flex items-center gap-2">
        <span className={`min-w-0 flex-1 leading-snug ${won ? "font-bold" : ""} ${ids.includes(snap.me) ? "text-pd-accent" : ""}`}>
          {ids.map(name).join(" / ")}
        </span>
        <span className={`w-8 text-right font-bold tabular-nums ${won ? "text-pd-accent" : "text-pd-faint"}`}>{score ?? "–"}</span>
      </div>
    );
    return (
      <li key={m.id} className="py-2">
        <p className="text-xs text-pd-muted">
          {[m.place && matchTitle(t, r, m), t("t.court", { n: m.court }), m.group !== undefined && groupName(t, m.group)].filter(Boolean).join(", ")}
        </p>
        {line(m.a, m.scoreA, scored && (m.scoreA as number) > (m.scoreB as number))}
        {line(m.b, m.scoreB, scored && (m.scoreB as number) > (m.scoreA as number))}
      </li>
    );
  };
  return (
    <div className="space-y-4">
      {x.rounds.map((r) => (
        <section key={r.n}>
          <h3 className="font-bold">{roundTitle(t, r)}</h3>
          <ul className="divide-y divide-pd-line">{r.matches.map((m) => match(m, r))}</ul>
          {r.byes.length > 0 && !isPairFormat(x.format) && (
            <p className="mt-1 text-sm text-pd-muted">
              {t("t.resting")}: {r.byes.map(name).join(", ")}
            </p>
          )}
        </section>
      ))}
    </div>
  );
}
