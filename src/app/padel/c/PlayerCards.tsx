"use client";

import { usePadel } from "../ui/PadelProvider";
import { Avatar } from "../ui/Avatar";
import { Place, Section } from "../ui/parts";
import { IconCalendar, IconPin } from "../ui/art";
import { groupName, matchTitle } from "../ui/stage.ts";
import { arrivalTime, daysBetween, leaf, longDate, today } from "../core/when.ts";
import { average, diff, groupTable, isScored, standings } from "../core/standings.ts";
import { shownPlace, tallyWinRate, type Result } from "../core/playerStats.ts";
import type { InviteSnapshot } from "../core/invite.ts";
import { RulesBoard } from "../ui/Rules";
import { isPairFormat, venueMap, venueName, type Tournament } from "../core/types.ts";
import { Court } from "./Court";

/* The pieces of a player's page: when and where, their next match, how they
   are doing, how it is played, and their record. */

export type Ok = Extract<InviteSnapshot, { state: "ok" }>;

/* ── when and where ────────────────────────────────────────── */

export function Ticket({ tournament: x, token }: { tournament: Tournament; token: string }) {
  const { t, lang } = usePadel();
  const venue = venueName(x.venue);
  const map = venueMap(x.venue);
  const over = x.status === "finished";
  const days = x.date ? daysBetween(today(), x.date) : null;
  const countdown =
    over || days === null || days < 0 ? null : days === 0 ? t("me.today") : days === 1 ? t("me.tomorrow") : t("me.inDays", { n: days });
  const l = x.date ? leaf(x.date, lang) : null;
  const button =
    "flex min-h-12 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-pd-line-strong bg-pd-card px-2 text-sm font-semibold active:bg-pd-sunken";

  return (
    <div className="mt-5">
      <div className="flex items-center gap-4">
        <div
          className={`w-[4.75rem] shrink-0 overflow-hidden rounded-2xl border bg-pd-card text-center ${l ? "border-pd-line" : "border-dashed border-pd-line-strong"}`}
          aria-hidden="true"
        >
          <p className={`py-1 text-sm font-semibold ${l ? "bg-pd-accent text-white" : "bg-pd-sunken text-pd-muted"}`}>{l?.weekday ?? "–"}</p>
          <p className={`pt-1 text-4xl font-bold leading-none tabular-nums ${l ? "" : "text-pd-faint"}`}>{l?.day ?? "?"}</p>
          <p className="pb-1.5 pt-0.5 text-sm font-medium text-pd-muted">{l?.month ?? "–"}</p>
        </div>
        <div className="min-w-0">
          {x.date ? (
            <>
              <p className="text-balance font-semibold leading-snug">{longDate(x.date, lang)}</p>
              {x.time && <p className="mt-0.5 text-xl font-bold leading-tight tabular-nums">{t("when.starts", { time: x.time })}</p>}
              {countdown && <p className="mt-0.5 text-sm font-semibold text-pd-accent">{countdown}</p>}
            </>
          ) : (
            <>
              <p className="font-semibold">{t("when.unset")}</p>
              <p className="mt-0.5 text-sm leading-snug text-pd-muted">{t("when.unsetHint")}</p>
            </>
          )}
        </div>
      </div>

      {x.time && !over && (
        <p className="mt-4 rounded-xl bg-pd-accent-soft px-4 py-3 text-sm leading-snug">{t("when.arrive", { time: arrivalTime(x.time) })}</p>
      )}

      {venue && (
        <p className="mt-4 flex items-center gap-1.5 font-semibold">
          <IconPin size={18} className="shrink-0 text-pd-accent" />
          {venue}
        </p>
      )}
      {!over && (map || (x.date && x.time)) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {x.date && x.time && (
            <a href={`/api/padel/invite/${encodeURIComponent(token)}/calendar`} className={button}>
              <IconCalendar size={18} className="text-pd-accent" />
              {t("me.calendar")}
            </a>
          )}
          {map && (
            <a href={map} target="_blank" rel="noreferrer" className={button}>
              <IconPin size={18} className="text-pd-accent" />
              {t("me.directions")}
            </a>
          )}
        </div>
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
      <Section title={t("me.next")}>
        <div className="rounded-2xl border border-pd-line bg-pd-card p-4">
          <p className="mb-3 text-center text-lg font-bold">{[matchTitle(t, r, m), t("t.court", { n: m.court })].join(", ")}</p>
          <Court us={[me, ...us.filter((id) => id !== me)]} them={them} name={name} photos={snap.photos} className="mx-auto h-80 max-w-[17rem]" />
        </div>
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
  const place = i + 1;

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

export function HowToPlay({ tournament: x }: { tournament: Tournament }) {
  const { t } = usePadel();
  const facts = [
    // For groups the count depends on the draw and the knockout still to come.
    ...(x.format !== "groups" && x.plannedRounds > 1 ? [t("me.rounds", { n: x.plannedRounds })] : []),
    x.courts === 1 ? t("me.court1") : t("me.courts", { n: x.courts }),
  ];
  return (
    <Section title={t("me.format")}>
      <div className="rounded-2xl border border-pd-line bg-pd-card p-4">
        <p className="text-lg font-bold">{t(`format.${x.format}`)}</p>
        <p className="mt-1 leading-snug text-pd-ink2">{t(`format.${x.format}.desc`)}</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {facts.map((f) => (
            <li key={f} className="rounded-lg bg-pd-sunken px-2.5 py-1.5 text-sm font-semibold text-pd-ink2">
              {f}
            </li>
          ))}
        </ul>
        <h3 className="mt-5 font-bold">{t("rules.title")}</h3>
        <RulesBoard tournament={x} />
      </div>
    </Section>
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
      <Section title={t("me.record")}>
        <p className="rounded-2xl border border-pd-line bg-pd-card p-4 leading-snug text-pd-ink2">{t("me.first")}</p>
      </Section>
    );
  }
  const stats = [
    { label: t("stats.winRate"), value: Math.round(tallyWinRate(p.total) * 100) + "%" },
    { label: t("stats.games"), value: p.total.played },
    ...(p.rank ? [{ label: t("me.rank"), value: t("me.rankOf", { place: p.rank.place, n: p.rank.of }) }] : []),
    { label: t("me.titles"), value: p.titles },
  ];
  return (
    <>
      <Section title={t("me.record")}>
        <div className="rounded-2xl border border-pd-line bg-pd-card p-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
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
        </div>
      </Section>

      {p.meetings.length > 0 && (
        <Section title={t("me.meetings")}>
          <ul className="divide-y divide-pd-line overflow-hidden rounded-2xl border border-pd-line bg-pd-card">
            {p.meetings.map((m) => (
              <li key={m.playerId} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={snap.names[m.playerId] ?? "?"} photo={snap.photos[m.playerId]} size={40} />
                <div className="min-w-0">
                  <p className="font-semibold">{snap.names[m.playerId] ?? "?"}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm tabular-nums text-pd-muted">
                    {m.with.played > 0 && <span>{t("me.with", { won: m.with.won, n: m.with.played })}</span>}
                    {m.against.played > 0 && <span>{t("me.against", { won: m.against.won, n: m.against.played })}</span>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {p.history.length > 0 && (
        <Section title={t("me.past")}>
          <ul className="divide-y divide-pd-line overflow-hidden rounded-2xl border border-pd-line bg-pd-card">
            {p.history.map((h) => {
              const { place, field } = shownPlace(h);
              return (
                <li key={h.tournamentId} className="flex items-center gap-3 px-4 py-3">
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
        </Section>
      )}
    </>
  );
}
