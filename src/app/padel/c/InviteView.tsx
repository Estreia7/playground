"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePadel } from "../ui/PadelProvider";
import { LangToggle } from "../ui/parts";
import { IconCheck, IconClock, IconLive, LogoTile } from "../ui/art";
import { GroupsStandings, StandingsTable } from "../ui/StandingsTables";
import { ChangeAlert, ChangeLog } from "./Changes";
import { HowToPlay, NextMatch, Record, Standing, Ticket, type Ok } from "./PlayerCards";
import { DrawReveal } from "./DrawReveal";
import { hasSeen, markSeen, playerKey } from "./seen.ts";
import { Avatar } from "../ui/Avatar";
import { MyPhoto } from "./MyPhoto";
import { groupName, matchTitle, roundTitle } from "../ui/stage.ts";
import { isScored } from "../core/standings.ts";
import type { InviteSnapshot } from "../core/invite.ts";
import { drawsItself, isKnockoutFormat, isPairFormat, type Match, type Round } from "../core/types.ts";

/* A player's invite. Before the draw: who is invited, who has said yes, and
   the button to say yes. After it: their next match, where they stand, and the
   whole draw. In both, when and where, how it is played, and their record. It all updates live, so the page left open in
   a pocket turns into the draw the moment the last player confirms. */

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
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-16 lg:max-w-6xl 2xl:max-w-[88rem] lg:px-8">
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

  const person = (id: string) => {
    const at = snap.confirmed[id];
    return (
      <li key={id} className={`flex items-center gap-3 px-4 py-3 ${id === me ? "bg-pd-accent-soft/60" : ""}`}>
        <span className="relative shrink-0" aria-hidden>
          <Avatar name={name(id)} photo={snap.photos[id]} size={44} />
          <span
            className={`absolute -bottom-0.5 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-pd-card text-white ${at ? "bg-pd-good" : "bg-pd-faint"}`}
          >
            {at ? <IconCheck size={11} /> : <IconClock size={11} />}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">
            {name(id)}
            {id === me && <span className="ml-1.5 text-sm font-normal text-pd-accent">{t("invite.you")}</span>}
          </span>
          <span className={`block text-sm ${at ? "text-pd-good" : "text-pd-muted"}`}>
            {at ? t("invite.confirmedAt", { when: when(at) }) : t("invite.waiting")}
          </span>
        </span>
      </li>
    );
  };

  return (
    <>
      {revealing && <DrawReveal key={drawKey} tournament={x} me={me} names={snap.names} photos={snap.photos} onDone={endReveal} />}
      <main inert={revealing}>
        <ChangeAlert tournament={x} token={token} />
        <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-10">
          <section className="overflow-hidden rounded-3xl border border-pd-line lg:sticky lg:top-6 bg-[linear-gradient(180deg,#edf2fe_0%,#ffffff_75%)] p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-balance break-words text-3xl font-bold leading-tight tracking-tight">{x.name}</h1>
                <p className="mt-1 text-lg leading-snug text-pd-ink2">
                  {t(x.status === "finished" ? "me.greetDone" : drawn ? "me.greetDrawn" : "me.greet", { name: name(me).split(" ")[0] })}
                </p>
              </div>
              <MyPhoto snap={snap} token={token} onSnap={onSnap} />
            </div>
            <Ticket tournament={x} token={token} />

            {x.status !== "finished" &&
              (!drawn || !mine) &&
              (mine ? (
                <p className="mt-5 flex items-center gap-2 rounded-2xl bg-pd-good/10 px-4 py-3 font-semibold text-pd-good">
                  <IconCheck size={20} />
                  {t("invite.youConfirmed", { when: when(mine) })}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={accept}
                  disabled={busy}
                  className="mt-5 min-h-14 w-full rounded-2xl bg-pd-accent text-lg font-bold text-white shadow-[0_10px_24px_-12px_rgba(53,99,233,0.9)] active:brightness-95 disabled:opacity-60"
                >
                  {busy ? t("invite.confirming") : t("invite.accept")}
                </button>
              ))}
            {error && (
              <p role="alert" className="mt-3 text-sm text-pd-danger">
                {error}
              </p>
            )}
            {drawn && snap.live && (
              <Link
                href={`/padel/live/${snap.live}`}
                className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-pd-ink font-bold text-pd-on-ink active:bg-pd-ink-press"
              >
                <IconLive size={18} />
                {t("invite.watchLive")}
              </Link>
            )}
            {x.status === "active" && (
              <button
                type="button"
                onClick={() => setReplaying(true)}
                className="mt-3 min-h-11 w-full rounded-xl text-sm font-semibold text-pd-accent active:bg-pd-accent-soft"
              >
                {t("reveal.again")}
              </button>
            )}
          </section>

          <div>
            {!drawn && (
              <>
                <div className="mt-4 rounded-2xl lg:mt-0 border border-pd-line bg-pd-card p-4">
                  <p className="font-semibold">{t("invite.howTitle")}</p>
                  <p className="mt-1 text-sm leading-snug text-pd-muted">{t(drawsItself(x) ? "invite.how" : "invite.howPairs")}</p>
                  <p className="mt-3 text-2xl font-bold tabular-nums">
                    {done}
                    <span className="text-base text-pd-faint">/{total}</span>
                    <span className="ml-2 text-sm font-normal text-pd-muted">{t("invite.confirmedCount")}</span>
                  </p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-pd-sunken">
                    <div className="pd-bar h-full rounded-full bg-pd-accent" style={{ width: `${(done / total) * 100}%` }} />
                  </div>
                </div>

                <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wider text-pd-muted">
                  {pairs ? t("invite.pairs") : t("invite.players")}
                </h2>
                {pairs ? (
                  <div className="space-y-3">
                    {(x.teams ?? []).map((pair, i) => (
                      <div key={pair.join()} className="overflow-hidden rounded-2xl border border-pd-line bg-pd-card">
                        <p className="border-b border-pd-line bg-pd-sunken/60 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-pd-muted">
                          {t("new.team", { n: i + 1 })}
                        </p>
                        <ul className="divide-y divide-pd-line">{pair.map(person)}</ul>
                      </div>
                    ))}
                  </div>
                ) : (
                  <ul className="divide-y divide-pd-line overflow-hidden rounded-2xl border border-pd-line bg-pd-card">{x.playerIds.map(person)}</ul>
                )}
              </>
            )}

            <div className={drawn ? "mt-6 lg:mt-0" : "mt-6"}>
              {drawn && (
                <>
                  <Standing snap={snap} />
                  {x.status === "active" && <NextMatch snap={snap} />}
                  <HowToPlay tournament={x} />
                  <Draw snap={snap} />
                </>
              )}
              {!drawn && <HowToPlay tournament={x} />}
              <Record snap={snap} />
              <ChangeLog tournament={x} />
            </div>
          </div>
        </div>
      </main>
    </>
  );
}

/** The player's own matches, the table, then every match. */
function Draw({ snap }: { snap: Ok }) {
  const { t } = usePadel();
  const x = snap.tournament;
  const name = (id: string) => snap.names[id] ?? "?";
  const side = (ids: readonly string[]) => ids.map(name).join(" / ");
  const has = (m: Match) => m.a.includes(snap.me) || m.b.includes(snap.me);
  const mine = x.rounds.flatMap((r) => r.matches.filter(has).map((m) => ({ m, r })));

  const match = (m: Match, r: Round, showRound: boolean) => {
    const scored = isScored(m);
    const aWon = scored && (m.scoreA as number) > (m.scoreB as number);
    const bWon = scored && (m.scoreB as number) > (m.scoreA as number);
    const line = (ids: readonly string[], score: number | null, won: boolean) => (
      <div className="flex items-center gap-2">
        <span className={`min-w-0 flex-1 ${won ? "font-bold" : ""} ${ids.includes(snap.me) ? "text-pd-accent" : ""}`}>{side(ids)}</span>
        <span className={`w-8 text-right text-lg font-bold tabular-nums ${won ? "text-pd-accent" : "text-pd-faint"}`}>{score ?? "–"}</span>
      </div>
    );
    return (
      <li key={m.id} className={`rounded-xl border px-4 py-3 ${has(m) ? "border-pd-accent/40 bg-pd-accent-soft/40" : "border-pd-line bg-pd-card"}`}>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-pd-muted">
          {(showRound || m.place) && <>{matchTitle(t, r, m)} · </>}
          {t("t.court", { n: m.court })}
          {m.group !== undefined && <> · {groupName(t, m.group)}</>}
        </p>
        <div className="space-y-0.5">
          {line(m.a, m.scoreA, aWon)}
          {line(m.b, m.scoreB, bWon)}
        </div>
      </li>
    );
  };

  return (
    <>
      {mine.length > 0 && (
        <>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-pd-muted">{t("invite.yourGames")}</h2>
          <ul className="mb-6 space-y-2">{mine.map(({ m, r }) => match(m, r, true))}</ul>
        </>
      )}

      <div className="mb-6">
        {isKnockoutFormat(x.format) ? (
          <GroupsStandings tournament={x} nameOf={name} me={snap.me} />
        ) : (
          <>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-pd-muted">{t("t.table")}</h2>
            <StandingsTable tournament={x} nameOf={name} me={snap.me} />
          </>
        )}
      </div>

      {/* Folded away: the player's own games are already above. */}
      <details className="mb-6 rounded-2xl border border-pd-line bg-pd-card px-4">
        <summary className="flex min-h-14 cursor-pointer items-center font-bold">{t("invite.allGames")}</summary>
        <div className="mt-3 space-y-5">
          {x.rounds.map((r) => (
            <section key={r.n}>
              <p className="mb-2 font-bold">{roundTitle(t, r)}</p>
              <ul className="space-y-2">{r.matches.map((m) => match(m, r, false))}</ul>
              {r.byes.length > 0 && !isPairFormat(x.format) && (
                <p className="mt-2 text-sm text-pd-muted">
                  {t("t.resting")}: {r.byes.map(name).join(", ")}
                </p>
              )}
            </section>
          ))}
        </div>
        <div className="h-4" />
      </details>
    </>
  );
}
