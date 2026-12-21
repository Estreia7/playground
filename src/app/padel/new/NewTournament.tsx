"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { errorText, usePadel } from "../ui/PadelProvider";
import { Page, Section, Stepper, TopBar } from "../ui/parts";
import { CreatingOverlay } from "../ui/CreatingOverlay";
import { RenameSheet } from "../ui/RenameSheet";
import { IconPencil } from "../ui/art";
import { koKey } from "../ui/stage.ts";
import { groupStageRounds, maxCourts, suggestedRounds, teamRounds } from "../core/schedule.ts";
import { defaultShape, groupShapes, groupSizes, type GroupShape } from "../core/groups.ts";
import { LIMITS, isPairFormat, venueName, type Format, type VenueId } from "../core/types.ts";
import { VenuePicker } from "../ui/VenuePicker";
import { WhenFields } from "../ui/When";
import { longDate } from "../core/when.ts";
import type { Key } from "../ui/i18n.ts";
import { Step } from "./Step";

const POINT_PRESETS = [16, 21, 24, 32];
const FORMATS: Format[] = ["americano", "mexicano", "teams", "groups"];

const STEPS = ["format", "venue", "when", "players", "rules", "invites"] as const;
type StepId = (typeof STEPS)[number];
const STEP_TITLE: Record<StepId, Key> = {
  format: "new.format",
  venue: "new.venue",
  when: "new.when",
  players: "new.players",
  rules: "new.rules",
  invites: "new.invites",
};
/** How long a step takes to open; the same as in padel.css. */
const STEP_MS = 280;

const same = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" }) === 0;
/** Lower case, accents and extra spaces gone: what a search compares. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

export function NewTournament() {
  const { club, t, act, lang } = usePadel();
  const router = useRouter();

  const [name, setName] = useState("");
  const [format, setFormat] = useState<Format | null>(null);
  const [players, setPlayers] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [courtsChoice, setCourts] = useState<number | null>(null);
  const [roundsChoice, setRounds] = useState<number | null>(null);
  const [scoring, setScoring] = useState<"points" | "games">("points");
  const [total, setTotal] = useState(24);
  const [saving, setSaving] = useState(false);
  // Set once the server has the tournament. The loader waits for both this and
  // its own minimum time before opening it.
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [shapeChoice, setShape] = useState<GroupShape | null>(null);
  // "Played before" can switch to fixing names instead of picking players.
  const [editingNames, setEditingNames] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [venue, setVenue] = useState<VenueId>();
  // Left empty on purpose: a wrong default day would go out in every invite.
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  // Players confirm through their own link before the draw. Off for a game
  // put together on the spot, with everyone already at the court.
  const [confirm, setConfirm] = useState(true);
  const [open, setOpen] = useState<StepId | null>("format");
  const [seen, setSeen] = useState({ rules: false, invites: false });
  const heads = useRef<Partial<Record<StepId, HTMLButtonElement | null>>>({});
  const createButton = useRef<HTMLButtonElement>(null);

  const n = players.length;
  const pairs = format !== null && isPairFormat(format);
  const shapes = format === "groups" && n % 2 === 0 ? groupShapes(n / 2) : [];
  // The organiser's pick while it still fits the field, the usual one otherwise.
  const shape =
    shapes.find((s) => s.groups === shapeChoice?.groups && s.qualifiers === shapeChoice?.qualifiers) ?? (shapes.length ? defaultShape(n / 2) : null);
  const courtsMax = Math.max(1, maxCourts(n, format ?? "americano"));
  // Until the organiser touches them, courts and rounds follow the field size.
  const courts = Math.min(courtsChoice ?? courtsMax, courtsMax);
  const autoRounds = suggestedRounds(n, courts);
  const rounds = roundsChoice ?? autoRounds;

  const known = useMemo(() => {
    const recent = new Map<string, number>();
    club?.tournaments.forEach((x, i) => x.playerIds.forEach((id) => !recent.has(id) && recent.set(id, i)));
    return (club?.players ?? []).slice().sort((a, b) => (recent.get(a.id) ?? 1e9) - (recent.get(b.id) ?? 1e9) || a.name.localeCompare(b.name));
  }, [club]);

  /* Typing a name narrows "already played" to the people it could be, so the
     right chip is a tap away in a long club. Only the text after the last
     comma counts, since a pasted list is still being typed. Accents and case
     are ignored ("goncalo" finds "Gonçalo"), and names that start with what
     was typed come first. */
  const query = fold(draft.split(/[,;\n]/).pop() ?? "");
  const shown = useMemo(() => {
    if (!query) return known;
    const hits = known.filter((p) => fold(p.name).includes(query));
    const starts = (nm: string) =>
      fold(nm)
        .split(" ")
        .some((w) => w.startsWith(query));
    return hits.sort((a, b) => Number(starts(b.name)) - Number(starts(a.name)));
  }, [known, query]);

  function add(raw: string) {
    const names = raw
      .split(/[,;\n]/)
      .map((s) => s.replace(/\s+/g, " ").trim().slice(0, LIMITS.maxNameLength))
      .filter(Boolean);
    setPlayers((prev) => {
      const next = prev.slice();
      for (const nm of names) if (!next.some((p) => same(p, nm)) && next.length < LIMITS.maxPlayers) next.push(nm);
      return next;
    });
    setRounds(null);
  }

  function toggle(nm: string) {
    setPlayers((prev) => (prev.some((p) => same(p, nm)) ? prev.filter((p) => !same(p, nm)) : [...prev, nm]));
    setRounds(null);
  }

  /** A name fixed while picked stays picked under its new spelling. */
  function renamed(from: string, to: string) {
    setPlayers((prev) => {
      const next: string[] = [];
      for (const p of prev) {
        const nm = same(p, from) ? to : p;
        if (!next.some((x) => same(x, nm))) next.push(nm);
      }
      return next;
    });
  }

  function shuffleTeams() {
    setPlayers((prev) => {
      const out = prev.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    });
  }

  const playersOk = (f: Format | null) =>
    n >= LIMITS.minPlayers && (!f || !isPairFormat(f) || n % 2 === 0) && (f !== "groups" || groupShapes(n / 2).length > 0);
  const playersNote =
    n < LIMITS.minPlayers
      ? t(LIMITS.minPlayers - n === 1 ? "new.needOne" : "new.needMore", { n: LIMITS.minPlayers - n })
      : pairs && n % 2 === 1
        ? t("new.needEven")
        : playersOk(format)
          ? ""
          : t("new.needGroups");

  /* The steps. The first four need a choice. The last two come filled in with
     what is usual, and count once the organiser has looked at them. */
  const status = (f: Format | null): Record<StepId, boolean> => ({
    format: f !== null,
    venue: venue !== undefined,
    when: !!date && !!time,
    players: playersOk(f),
    rules: seen.rules && playersOk(f),
    invites: seen.invites,
  });
  const done = status(format);
  const missing = STEPS.find((s) => !done[s]);
  const ready = STEPS.filter((s) => done[s]).length;
  const left = STEPS.length - ready;

  /** Opens a step, or closes them all. Leaving a step means having seen it. */
  function show(id: StepId | null) {
    if (open === "invites" || (open === "rules" && playersOk(format))) setSeen((v) => ({ ...v, [open]: true }));
    setOpen(id);
  }

  /** On to the next step still to do, or to the button once there are none.
      `f` is the format when it was picked just now. */
  function advance(from: StepId, f: Format | null = format) {
    const after = { ...status(f), [from]: true };
    const order = [...STEPS.slice(STEPS.indexOf(from) + 1), ...STEPS];
    const to = order.find((s) => !after[s]) ?? null;
    show(to);
    // Once the steps have finished moving. The one just left takes the focus
    // away with it, so it is handed on.
    window.setTimeout(() => {
      const el = to ? heads.current[to] : createButton.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      // The whole step in view, clear of the bar at the top and the dock.
      const box = (el.closest("section") ?? el).getBoundingClientRect();
      if (box.top < 72 || box.bottom > window.innerHeight - 112) {
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ block: to ? "start" : "center", behavior: calm ? "auto" : "smooth" });
      }
    }, STEP_MS + 20);
  }

  const step = (id: StepId) => ({
    done: done[id],
    open: open === id,
    onToggle: () => show(open === id ? null : id),
    headRef: (el: HTMLButtonElement | null) => {
      heads.current[id] = el;
    },
  });

  /** The way out of a step; what is missing takes its place until it is done. */
  const next = (id: StepId, note = "") => (
    <button
      type="button"
      onClick={() => advance(id)}
      disabled={!done[id] && id !== "rules" && id !== "invites"}
      className="mt-5 min-h-12 w-full rounded-xl bg-pd-accent px-6 text-base font-bold text-white active:brightness-95 disabled:bg-pd-sunken disabled:text-pd-muted sm:w-auto sm:min-w-44"
    >
      {note || t("new.continue")}
    </button>
  );

  async function create() {
    if (missing || !format || saving) return;
    setSaving(true);
    setError("");
    const r = await act({
      type: "createTournament",
      name,
      format,
      scoring: scoring === "points" ? { kind: "points", total } : { kind: "games" },
      courts,
      rounds,
      players,
      ...(format === "groups" && shape ? { groups: shape.groups, qualifiers: shape.qualifiers } : {}),
      venue,
      date,
      time,
      confirm,
    });
    if (r.ok && r.id) {
      setCreatedId(r.id);
    } else {
      setSaving(false);
      setError(errorText(t, r.ok ? "server" : r.error));
    }
  }

  const openCreated = useCallback(() => {
    // ?share=1 opens the "send the matches" sheet on arrival: the whole point of
    // creating a tournament is to tell the group who plays whom.
    if (createdId) router.push(confirm ? `/padel/t/${createdId}` : `/padel/t/${createdId}?share=1`);
  }, [createdId, router, confirm]);

  // What the choices add up to, in one line.
  let summary = "";
  if (n >= LIMITS.minPlayers) {
    if (format === "teams") {
      if (n % 2 === 0) summary = t("new.teamsSummary", { rounds: teamRounds(n / 2, courts) });
    } else if (format === "groups") {
      if (shape) {
        summary = t("new.groupsSummary", {
          rounds: groupStageRounds(groupSizes(n / 2, shape.groups), courts),
          stage: t(`new.koPath.${(shape.groups * shape.qualifiers) as 2 | 4 | 8}`),
        });
      }
    } else if (format === "mexicano") {
      summary = t("new.mexicanoSummary");
    } else {
      const rest = n - courts * 4;
      const slots = rounds * courts * 4;
      const games = Math.floor(slots / n);
      summary = rest > 0 ? t("new.summary", { games: slots % n ? `${games}–${games + 1}` : games, rest }) : t("new.summaryNoRest", { games });
      if (slots % n) summary += " " + t("new.summaryUneven");
    }
  }

  const todo = t("new.todo");
  const rulesValue = [
    ...(format === "groups" && shape ? [t(shape.groups === 1 ? "new.oneGroupShort" : "new.groupsShort", { n: shape.groups })] : []),
    t(courts === 1 ? "new.courtOne" : "new.courtMany", { n: courts }),
    ...(pairs ? [] : [t(rounds === 1 ? "new.roundOne" : "new.roundMany", { n: rounds })]),
    scoring === "points" ? t("new.pointsShort", { n: total }) : t("new.games"),
  ].join(", ");

  const input =
    "min-h-12 w-full rounded-xl border border-pd-line bg-pd-card px-4 text-base text-pd-ink placeholder:text-pd-faint focus:border-pd-accent focus:outline-none";

  return (
    <>
      {saving && (
        <CreatingOverlay
          names={players}
          subtitle={(format ? t(`format.${format}`) + " · " : "") + t("home.players", { n })}
          ready={createdId !== null}
          onDone={openCreated}
        />
      )}
      {renaming && <RenameSheet playerId={renaming} onClose={() => setRenaming(null)} onRenamed={renamed} />}
      <TopBar title={t("new.title")} back="/padel" />
      <Page nav={false}>
        <div className="mx-auto lg:max-w-4xl">
          <div className="mb-5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-lg font-bold" role="status">
                {t("new.progress", { n: ready, total: STEPS.length })}
              </p>
              <p className="text-sm text-pd-muted">{missing ? t(left === 1 ? "new.leftOne" : "new.left", { n: left }) : t("new.allDone")}</p>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-pd-line" aria-hidden>
              <div className="pd-step-progress h-full rounded-full bg-pd-accent" style={{ width: `${(ready / STEPS.length) * 100}%` }} />
            </div>
          </div>

          <div className="space-y-3">
            <Step title={t("new.format")} value={format ? t(`format.${format}`) : todo} {...step("format")}>
              <div className="space-y-2 lg:grid lg:grid-cols-2 lg:gap-2 lg:space-y-0">
                {FORMATS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setFormat(f);
                      setRounds(null);
                      advance("format", f);
                    }}
                    aria-pressed={format === f}
                    className={`block w-full rounded-2xl border p-4 text-left ${
                      format === f ? "border-pd-accent bg-pd-accent/10" : "border-pd-line bg-pd-card"
                    }`}
                  >
                    <span className={`block text-lg font-bold ${format === f ? "text-pd-accent" : ""}`}>{t(`format.${f}`)}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-pd-muted">{t(`format.${f}.desc`)}</span>
                  </button>
                ))}
              </div>
            </Step>

            <Step title={t("new.venue")} value={venueName(venue) ?? todo} {...step("venue")}>
              <VenuePicker
                value={venue}
                onChange={setVenue}
                onPicked={(v) => {
                  setVenue(v);
                  advance("venue");
                }}
              />
              {next("venue")}
            </Step>

            <Step title={t("new.when")} value={[date && longDate(date, lang), time].filter(Boolean).join(", ") || todo} {...step("when")}>
              <WhenFields date={date} time={time} onDate={setDate} onTime={setTime} />
              {next("when")}
            </Step>

            <Step title={t("new.players")} value={n === 0 ? todo : playersNote || players.join(", ")} {...step("players")}>
              <div className="lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-8">
                <div>
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      add(draft);
                      setDraft("");
                    }}
                  >
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={t("new.addPlaceholder")}
                      aria-label={t("new.addPlaceholder")}
                      autoCapitalize="words"
                      autoComplete="off"
                      enterKeyHint="done"
                      className={input}
                    />
                    <button type="submit" className="min-h-12 shrink-0 rounded-xl bg-pd-sunken px-4 font-semibold active:bg-pd-line-strong">
                      {t("new.add")}
                    </button>
                  </form>

                  {known.length > 0 && (
                    <div className="mt-3">
                      <div className="mb-2 flex min-h-10 items-center justify-between gap-2">
                        <p className="text-sm text-pd-muted">
                          {t("new.known")}
                          {query && <span className="text-pd-muted"> · {t("new.knownFiltered", { n: shown.length, total: known.length })}</span>}
                        </p>
                        <button
                          type="button"
                          onClick={() => setEditingNames((v) => !v)}
                          aria-pressed={editingNames}
                          className={`flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${
                            editingNames ? "bg-pd-ink text-pd-on-ink" : "text-pd-muted active:bg-pd-sunken"
                          }`}
                        >
                          {editingNames ? (
                            t("new.editDone")
                          ) : (
                            <>
                              <IconPencil size={15} />
                              {t("new.editNames")}
                            </>
                          )}
                        </button>
                      </div>
                      {editingNames && <p className="mb-2 text-sm leading-snug text-pd-accent">{t("new.editHint")}</p>}
                      <div className="flex flex-wrap gap-2">
                        {shown.map((p) => {
                          const on = players.some((x) => same(x, p.name));
                          if (editingNames) {
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setRenaming(p.id)}
                                aria-label={t("new.editAria", { name: p.name })}
                                className="flex min-h-11 items-center gap-2 rounded-full border border-dashed border-pd-line-strong px-4 text-base text-pd-ink active:border-pd-accent"
                              >
                                {p.name}
                                <IconPencil size={14} className="text-pd-muted" />
                              </button>
                            );
                          }
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                toggle(p.name);
                                // Found and picked: clear the search for the next name.
                                if (query) setDraft("");
                              }}
                              aria-pressed={on}
                              className={`min-h-11 rounded-full border px-4 text-base ${
                                on ? "border-pd-accent bg-pd-ink font-semibold text-pd-on-ink" : "border-pd-line-strong text-pd-ink2"
                              }`}
                            >
                              {p.name}
                            </button>
                          );
                        })}
                      </div>
                      {query && shown.length === 0 && (
                        <p className="text-sm text-pd-muted">
                          {t("new.noMatch", {
                            q:
                              draft
                                .split(/[,;\n]/)
                                .pop()
                                ?.trim() ?? "",
                          })}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <div className="mt-5 lg:mt-0">
                  {n > 0 && <p className="mb-2 text-sm font-semibold text-pd-muted">{t(n === 1 ? "new.playersOne" : "new.playersCount", { n })}</p>}
                  {n === 0 ? (
                    <p className="text-sm text-pd-muted">{t("new.noneYet")}</p>
                  ) : (
                    <div>
                      {pairs && (
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <p className="text-sm text-pd-muted">{t("new.teamsHint")}</p>
                          <button
                            type="button"
                            onClick={shuffleTeams}
                            className="min-h-10 shrink-0 rounded-lg bg-pd-sunken px-3 text-sm font-semibold"
                          >
                            🔀 {t("new.shuffleTeams")}
                          </button>
                        </div>
                      )}
                      <ol className="divide-y divide-pd-line overflow-hidden rounded-2xl border border-pd-line bg-pd-card">
                        {players.map((p, i) => (
                          <li
                            key={p}
                            className={`flex min-h-12 items-center gap-3 pl-4 ${pairs && Math.floor(i / 2) % 2 === 1 ? "bg-pd-card" : "bg-pd-card"}`}
                          >
                            <span className="w-14 shrink-0 text-sm tabular-nums text-pd-muted">
                              {pairs ? (i % 2 === 0 ? t("new.team", { n: i / 2 + 1 }) : "") : i + 1}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-base">{p}</span>
                            <button
                              type="button"
                              onClick={() => toggle(p)}
                              aria-label={t("new.remove", { name: p })}
                              className="flex h-12 w-12 items-center justify-center text-xl text-pd-muted active:text-pd-danger"
                            >
                              ×
                            </button>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              </div>
              {next("players", playersNote)}
            </Step>

            <Step title={t("new.rules")} value={done.rules ? rulesValue : playersOk(format) ? t("new.toCheck") : todo} {...step("rules")}>
              {!playersOk(format) ? (
                <p className="text-sm text-pd-muted">{t("new.rulesFirst")}</p>
              ) : (
                <>
                  {format === "groups" && shape && (
                    <Section title={t("new.shape")}>
                      <div className="space-y-2" role="radiogroup" aria-label={t("new.shape")}>
                        {shapes.map((s) => {
                          const on = s.groups === shape.groups && s.qualifiers === shape.qualifiers;
                          const sizes = groupSizes(n / 2, s.groups);
                          const split =
                            s.groups === 1
                              ? t("new.oneGroup", { n: sizes[0] })
                              : sizes[0] === sizes[sizes.length - 1]
                                ? t("new.groupsOf", { g: s.groups, n: sizes[0] })
                                : t("new.groupsOfUneven", { g: s.groups, a: sizes[sizes.length - 1], b: sizes[0] });
                          const through =
                            s.groups === 1
                              ? t("new.throughSingle", { q: s.qualifiers })
                              : s.qualifiers === 1
                                ? t("new.throughOne")
                                : t("new.throughEach", { q: s.qualifiers });
                          return (
                            <button
                              key={s.groups + "x" + s.qualifiers}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              onClick={() => setShape(s)}
                              className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left ${
                                on ? "border-pd-accent bg-pd-accent/10" : "border-pd-line bg-pd-card"
                              }`}
                            >
                              <span className="min-w-0 flex-1">
                                <span className={`block text-base font-bold ${on ? "text-pd-accent" : ""}`}>{split}</span>
                                <span className="mt-0.5 block text-sm leading-snug text-pd-muted">{through}</span>
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${
                                  on ? "bg-pd-ink text-pd-on-ink" : "bg-pd-sunken text-pd-ink2"
                                }`}
                              >
                                {t(koKey(s.groups * s.qualifiers))}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </Section>
                  )}

                  <div className="mb-6 grid grid-cols-1 gap-x-10 gap-y-4 sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-base font-semibold">{t("new.courts")}</span>
                      <Stepper
                        label={t("new.courts")}
                        value={courts}
                        min={1}
                        max={courtsMax}
                        onChange={(v) => {
                          setCourts(v);
                          setRounds(null);
                        }}
                      />
                    </div>
                    {!pairs && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-base font-semibold">{t("new.rounds")}</span>
                        <Stepper label={t("new.rounds")} value={rounds} min={1} max={LIMITS.maxRounds} onChange={setRounds} />
                      </div>
                    )}
                    {summary && <p className="text-sm leading-snug text-pd-muted sm:col-span-2">{summary}</p>}
                  </div>

                  <Section title={t("new.scoring")}>
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-pd-sunken p-1">
                      {(["points", "games"] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setScoring(k)}
                          aria-pressed={scoring === k}
                          className={`min-h-11 rounded-lg font-semibold ${scoring === k ? "bg-pd-card text-pd-ink shadow-[0_1px_2px_rgba(22,24,29,0.08),0_2px_6px_-2px_rgba(22,24,29,0.1)]" : "text-pd-muted"}`}
                        >
                          {t(k === "points" ? "new.points" : "new.games")}
                        </button>
                      ))}
                    </div>
                    {scoring === "points" ? (
                      <div className="mt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {POINT_PRESETS.map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => setTotal(v)}
                              aria-pressed={total === v}
                              className={`min-h-11 min-w-14 rounded-xl border text-lg font-bold tabular-nums ${
                                total === v ? "border-pd-accent bg-pd-ink text-pd-on-ink" : "border-pd-line-strong text-pd-ink2"
                              }`}
                            >
                              {v}
                            </button>
                          ))}
                          <div className="ml-auto">
                            <Stepper
                              label={t("new.points")}
                              value={total}
                              min={LIMITS.minPointsTotal}
                              max={LIMITS.maxPointsTotal}
                              onChange={setTotal}
                            />
                          </div>
                        </div>
                        <p className="mt-2 text-sm text-pd-muted">{t("new.pointsDesc", { n: total })}</p>
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-pd-muted">{t("new.gamesDesc")}</p>
                    )}
                  </Section>
                  {next("rules")}
                </>
              )}
            </Step>

            <Step
              title={t("new.invites")}
              value={done.invites ? [name.trim(), t(confirm ? "new.confirmYes" : "new.confirmNo")].filter(Boolean).join(". ") : t("new.toCheck")}
              {...step("invites")}
            >
              <Section title={t("new.name")}>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("new.namePlaceholder")}
                  aria-label={t("new.name")}
                  maxLength={LIMITS.maxNameLength}
                  className={input}
                />
              </Section>
              <button
                type="button"
                role="switch"
                aria-checked={confirm}
                onClick={() => setConfirm((v) => !v)}
                className="flex w-full items-center gap-4 rounded-2xl border border-pd-line p-4 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-bold">{t("new.confirm")}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-pd-muted">{confirm ? t("new.confirmOn") : t("new.confirmOff")}</span>
                </span>
                <span
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${confirm ? "bg-pd-accent" : "bg-pd-line-strong"}`}
                  aria-hidden
                >
                  <span
                    className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${confirm ? "translate-x-[1.375rem]" : "translate-x-0.5"}`}
                  />
                </span>
              </button>
              {next("invites")}
            </Step>
          </div>

          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-pd-danger/10 px-4 py-3 text-pd-danger">
              {error}
            </p>
          )}

          {/* Follows the thumb on a phone once there is something to press. */}
          <div
            className={`-mx-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 lg:static lg:mx-0 lg:bg-none lg:px-0 ${
              missing ? "" : "sticky bottom-0 bg-gradient-to-t from-pd-page via-pd-page to-transparent"
            }`}
          >
            <button
              ref={createButton}
              type="button"
              onClick={create}
              disabled={!!missing || saving}
              className="min-h-14 w-full rounded-2xl bg-pd-ink text-lg font-bold text-pd-on-ink active:bg-pd-ink-press disabled:bg-pd-sunken disabled:text-pd-muted"
            >
              {saving
                ? t("new.creating")
                : missing
                  ? t("new.missing", { step: t(STEP_TITLE[missing]) })
                  : t(confirm ? "new.createInvite" : "new.create")}
            </button>
          </div>
        </div>
      </Page>
    </>
  );
}
