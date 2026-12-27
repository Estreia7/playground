"use client";

import Link from "next/link";
import { usePadel } from "../ui/PadelProvider";
import { Avatar } from "../ui/Avatar";
import { Place, Section } from "../ui/parts";
import { IconCalendar, IconLive, IconPin, IconShuffle } from "../ui/art";
import { groupName, matchTitle } from "../ui/stage.ts";
import { arrivalTime, daysBetween, leaf, longDate, today } from "../core/when.ts";
import { average, diff, groupTable, isScored, finalPlaces, standings } from "../core/standings.ts";
import { shownPlace, tallyWinRate, type Result } from "../core/playerStats.ts";
import type { InviteSnapshot } from "../core/invite.ts";
import { RulesBoard, useRuleRows } from "../ui/Rules";
import { isPairFormat, venueMap, venueName, type Tournament } from "../core/types.ts";
import { Court } from "./Court";
import { Fold } from "./Fold";

/* The pieces of a player's page: when and where, their next match, how they
   are doing, how it is played, and their record. */

export type Ok = Extract<InviteSnapshot, { state: "ok" }>;

/* ── when and where ────────────────────────────────────────── */

/** The day, the hour and the club, at a glance. The leaf carries the date. */
export function Ticket({ tournament: x }: { tournament: Tournament }) {
  const { t, lang } = usePadel();
  const venue = venueName(x.venue);
  const over = x.status === "finished";
  const days = x.date ? daysBetween(today(), x.date) : null;
  const countdown =
    over || days === null || days < 0 ? null : days === 0 ? t("me.today") : days === 1 ? t("me.tomorrow") : t("me.inDays", { n: days });
  const l = x.date ? leaf(x.date, lang) : null;

  return (
    <div className="mt-4">
      <div className="flex items-center gap-4">
        <div
          className={`w-[4.75rem] shrink-0 overflow-hidden rounded-2xl border bg-pd-card text-center ${l ? "border-pd-line" : "border-dashed border-pd-line-strong"}`}
          aria-hidden="true"
        >
          <p className={`py-1 text-sm font-semibold ${l ? "bg-pd-accent text-white" : "bg-pd-sunken text-pd-muted"}`}>{l?.weekday ?? "–"}</p>
          <p className={`pt-1 text-4xl font-bold leading-none tabular-nums ${l ? "" : "text-pd-faint"}`}>{l?.day ?? "?"}</p>
          <p className="pb-1.5 pt-0.5 text-sm font-medium text-pd-muted">{l?.month ?? "–"}</p>
        </div>
        <div className="min-w-0 space-y-0.5">
          {x.date ? (
            <>
              <p className="sr-only">{longDate(x.date, lang)}</p>
              {countdown && <p className="text-sm font-semibold text-pd-accent">{countdown}</p>}
              {x.time ? (
                <p className="text-xl font-bold leading-tight tabular-nums">{t("when.starts", { time: x.time })}</p>
              ) : (
                <p className="font-semibold leading-snug" aria-hidden="true">
                  {longDate(x.date, lang)}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="font-semibold">{t("when.unset")}</p>
              <p className="text-sm leading-snug text-pd-muted">{t("when.unsetHint")}</p>
            </>
          )}
          {venue && (
            <p className="flex items-center gap-1 font-semibold">
              <IconPin size={17} className="-ml-0.5 shrink-0 text-pd-accent" />
              {venue}
            </p>
          )}
        </div>
      </div>
      {x.time && !over && (
        <p className="mt-3 rounded-xl bg-pd-accent-soft px-3 py-2 text-sm font-medium leading-snug">
          {t("when.arriveEarly", { time: arrivalTime(x.time) })}
        </p>
      )}
    </div>
  );
}

const action =
  "flex min-h-12 flex-[1_1_40%] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 text-sm font-semibold max-[389px]:gap-1 max-[389px]:px-1.5 max-[389px]:text-[0.8125rem]";
const quiet = "border-pd-line-strong bg-pd-card active:bg-pd-sunken";

/** What there is to tap, two by two. */
export function TicketActions({ snap, token, onReplay }: { snap: Ok; token: string; onReplay?: () => void }) {
  const { t } = usePadel();
  const x = snap.tournament;
  const over = x.status === "finished";
  const map = venueMap(x.venue);
  const icon = "shrink-0 text-pd-accent";
  return (
    <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
      {snap.live && x.status !== "pending" && (
        <Link href={`/padel/live/${snap.live}`} className={`${action} border-pd-ink bg-pd-ink text-pd-on-ink active:bg-pd-ink-press`}>
          <IconLive size={18} />
          {t("invite.watchLive")}
        </Link>
      )}
      {onReplay && (
        <button type="button" onClick={onReplay} className={`${action} ${quiet}`}>
          <IconShuffle size={18} className={icon} />
          {t("reveal.again")}
        </button>
      )}
      {!over && x.date && x.time && (
        <a href={`/api/padel/invite/${encodeURIComponent(token)}/calendar`} className={`${action} ${quiet}`}>
          <IconCalendar size={18} className={icon} />
          {t("me.calendar")}
        </a>
      )}
      {!over && map && (
        <a href={map} target="_blank" rel="noreferrer" className={`${action} ${quiet}`}>
          <IconPin size={18} className={icon} />
          {t("me.directions")}
        </a>
      )}
    </div>
  );
}

/* ── next match and standing ───────────────────────────────── */

export function NextMatch({ snap }: { snap: Ok }) {
  const { t } = usePadel();
  const { tournament: x, me } = snap;
  const name = (id: string) => snap.names[id] ?? "?";
  for (const r of x.rounds) {
    const m = r.matches.find((y) => !isScored(y) && (y.a.includes(me) || y.b.includes(me)));
    if (!m) continue;
    const [us, them] = m.a.includes(me) ? [m.a, m.b] : [m.b, m.a];
    return (
      <Section
        title={t("me.next")}
        aside={<b className="font-semibold text-pd-ink">{[matchTitle(t, r, m), t("t.court", { n: m.court })].join(", ")}</b>}
      >
        <Court wide us={[me, ...us.filter((id) => id !== me)]} them={them} name={name} photos={snap.photos} className="h-40 lg:h-44" />
      </Section>
    );
  }
  return (
    <Section title={t("me.next")}>
      <p className="rounded-2xl border border-pd-line bg-pd-card p-4 text-pd-ink2">{t("me.allPlayed")}</p>
    </Section>
  );
}

/** Where I stand right now, or where I finished. */
export function Standing({ snap }: { snap: Ok }) {
  const { t } = usePadel();
  const { tournament: x, me } = snap;
  const over = x.status === "finished";
  // In a straight bracket nobody holds a place until the last match is over.
  if (x.format === "knockout" && !over) return null;
  const group = !over && x.groups ? x.groups.findIndex((g) => g.some((p) => p.includes(me))) : -1;
  const table = group >= 0 ? { lines: groupTable(x, group), byAverage: false } : standings(x, (id) => snap.names[id] ?? "?");
  const i = table.lines.findIndex((l) => l.ids.includes(me));
  const line = table.lines[i];
  if (!line || line.played === 0) return null;
  const d = diff(line);
  const place = over ? finalPlaces(x, (id) => snap.names[id] ?? "?").placed[i].place : i + 1;

  return (
    <section className="mb-6 flex items-center gap-4 rounded-2xl border border-pd-line bg-pd-card p-4">
      <Place place={place} size={44} />
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-bold leading-tight">
          {over ? (place === 1 ? t("me.champion") : t("me.final", { place })) : t("me.place", { place })}{" "}
          <span className="text-base font-normal text-pd-muted">
            {group >= 0 ? t("me.placeGroup", { group: groupName(t, group) }) : t("me.placeOf", { n: table.lines.length })}
          </span>
        </h2>
        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Fact label={t("me.played")} value={line.played} />
          <Fact label={t("me.won")} value={line.won} />
          {isPairFormat(x.format) ? (
            <Fact label={t("me.diff")} value={(d > 0 ? "+" : "") + d} />
          ) : (
            <Fact
              label={table.byAverage ? t("stats.pointsPerGame") : t("me.points")}
              value={table.byAverage ? average(line).toFixed(1) : line.pointsFor}
            />
          )}
        </dl>
      </div>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-pd-muted">{label}</dt>
      <dd className="text-base font-bold tabular-nums">{value}</dd>
    </div>
  );
}

/* ── how it is played ──────────────────────────────────────── */

export function HowToPlay({ tournament: x, open }: { tournament: Tournament; open?: boolean }) {
  const { t } = usePadel();
  const first = useRuleRows()(x)[0];
  const facts = [
    // For groups the count depends on the draw and the knockout still to come.
    ...(x.format !== "groups" && x.plannedRounds > 1 ? [t("me.rounds", { n: x.plannedRounds })] : []),
    x.courts === 1 ? t("me.court1") : t("me.courts", { n: x.courts }),
  ];
  return (
    <Fold title={t("me.format")} hint={first.value} open={open}>
      <p className="font-bold">{t(`format.${x.format}`)}</p>
      <p className="mt-0.5 text-sm leading-snug text-pd-ink2">{t(x.format === "groups" ? "me.groupsDesc" : `format.${x.format}.desc`)}</p>
      <p className="mt-1 text-sm text-pd-ink2">{facts.join(", ")}</p>
      <div className="mt-2 border-t border-pd-line">
        <RulesBoard tournament={x} />
      </div>
    </Fold>
  );
}

/* ── the player's record ───────────────────────────────────── */

const RESULT: Record<Result, string> = {
  W: "bg-pd-accent text-white",
  D: "bg-pd-sunken text-pd-ink2",
  L: "border border-pd-line-strong text-pd-muted",
};

export function Record({ snap }: { snap: Ok }) {
  const { t } = usePadel();
  const p = snap.profile;
  if (p.total.played === 0) {
    return (
      <Fold title={t("me.record")} hint={t("me.firstShort")}>
        <p className="text-sm leading-snug text-pd-ink2">{t("me.first")}</p>
      </Fold>
    );
  }
  const stats = [
    { label: t("stats.winRate"), value: Math.round(tallyWinRate(p.total) * 100) + "%" },
    { label: t("stats.games"), value: p.total.played },
    ...(p.rank ? [{ label: t("me.rank"), value: t("me.rankOf", { place: p.rank.place, n: p.rank.of }) }] : []),
    { label: t("me.titles"), value: p.titles },
  ];
  const heading = "mt-5 text-sm font-semibold text-pd-muted";
  return (
    <Fold title={t("me.record")} hint={t("me.recordHint", { won: p.total.won, played: p.total.played })}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 lg:grid-cols-2">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col-reverse">
            <dt className="text-sm text-pd-muted">{s.label}</dt>
            <dd className="text-2xl font-bold leading-tight tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-pd-muted">{t("me.form")}</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {p.recentForm.map((r, i) => (
          <li key={i} className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold ${RESULT[r]}`}>
            <span aria-hidden="true">{t(`me.${r}`)}</span>
            <span className="sr-only">{t(`stats.c.result${r}`)}</span>
          </li>
        ))}
      </ul>
      {p.currentStreak >= 2 && <p className="mt-3 font-semibold">{t("stats.streakWins", { n: p.currentStreak })}</p>}

      {p.meetings.length > 0 && (
        <>
          <h3 className={heading}>{t("me.meetings")}</h3>
          <ul className="divide-y divide-pd-line">
            {p.meetings.map((m) => (
              <li key={m.playerId} className="flex items-center gap-3 py-2">
                <Avatar name={snap.names[m.playerId] ?? "?"} photo={snap.photos[m.playerId]} size={36} />
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{snap.names[m.playerId] ?? "?"}</p>
                  <p className="flex flex-wrap gap-x-4 text-sm tabular-nums text-pd-muted">
                    {m.with.played > 0 && <span>{t("me.with", { won: m.with.won, n: m.with.played })}</span>}
                    {m.against.played > 0 && <span>{t("me.against", { won: m.against.won, n: m.against.played })}</span>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {p.history.length > 0 && (
        <>
          <h3 className={heading}>{t("me.past")}</h3>
          <ul className="divide-y divide-pd-line">
            {p.history.map((h) => {
              const { place, field } = shownPlace(h);
              return (
                <li key={h.tournamentId} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{h.name}</span>
                    <span className="block text-sm text-pd-muted">{t("stats.c.matchesOf", { won: h.won, played: h.played })}</span>
                  </span>
                  {place <= 3 && <Place place={place} size={28} />}
                  <span className="shrink-0 text-right">
                    <span className="block font-bold leading-tight">{t("stats.nth", { place })}</span>
                    <span className="block text-sm text-pd-muted">
                      {t(isPairFormat(h.format) ? "stats.ofPairs" : "stats.ofPlayers", { n: field })}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Fold>
  );
}
