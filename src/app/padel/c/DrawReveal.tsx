"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ThinkingOrb } from "thinking-orbs";
import { usePadel } from "../ui/PadelProvider";
import { useScrollLock } from "../ui/overlay.ts";
import { groupName } from "../ui/stage.ts";
import type { Tournament } from "../core/types.ts";
import { Court } from "./Court";
import { buildReveal, FLIGHT_MS, schedule, type Board, type Opening } from "./reveal.ts";

/* The draw ceremony, played the first time a player, or the organiser, sees
   the draw.

   The orb is the bag the balls come out of. It shuffles the names, then serves
   one ball per player (or pair) onto the board, and ends on a court seen from
   above with the player's own first match on it. The organiser has no match of
   their own here: theirs ends on the full board.

   Nothing is decided here: the draw was made on the server and this replays
   it. The page underneath is already complete, so skipping loses nothing. */

type Phase = "mix" | "deal" | "end";

const MIX_MS = 2600;
const TICK_MS = 110;
const SETTLE_MS = 900;

const reducedQuery = "(prefers-reduced-motion: reduce)";
function useReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(reducedQuery);
      m.addEventListener("change", notify);
      return () => m.removeEventListener("change", notify);
    },
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );
}

/** True from the first moment the page is actually on screen. The invite is
    often left open in a pocket, and a ceremony nobody sees is wasted. */
function useOnceVisible() {
  const [seen, setSeen] = useState(() => document.visibilityState === "visible");
  useEffect(() => {
    if (seen) return;
    const check = () => {
      if (document.visibilityState === "visible") setSeen(true);
    };
    document.addEventListener("visibilitychange", check);
    check();
    return () => document.removeEventListener("visibilitychange", check);
  }, [seen]);
  return seen;
}

export function DrawReveal({
  tournament,
  me,
  names: latestNames,
  photos,
  onDone,
}: {
  tournament: Tournament;
  /** The player watching; null for the organiser. */
  me: string | null;
  names: Record<string, string>;
  photos: Record<string, string>;
  onDone: () => void;
}) {
  const { t } = usePadel();
  const reduced = useReducedMotion();
  const visible = useOnceVisible();
  // Frozen on open: a score arriving mid-ceremony must not restart it.
  const [plan] = useState(() => buildReveal(tournament, me));
  const [names] = useState(latestNames);
  const [title] = useState(tournament.name);
  const [played, setPhase] = useState<Phase>("mix");
  const [launched, setLaunched] = useState(0);
  const [landed, setLanded] = useState(0);
  const [tick, setTick] = useState(0);

  // Without motion there is no show to sit through, only the result.
  const phase: Phase = reduced ? "end" : played;

  const dialog = useRef<HTMLDivElement>(null);
  const orb = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const balls = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLButtonElement>(null);

  const name = (id: string) => names[id] ?? "?";
  const players = Object.values(names);

  useEffect(() => {
    if (!visible || reduced) return;
    const timers: number[] = [];
    const at = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    const roulette = window.setInterval(() => setTick((n) => n + 1), TICK_MS);
    const { launch, total } = schedule(plan.steps);

    at(MIX_MS, () => {
      window.clearInterval(roulette);
      setPhase("deal");
    });
    const start = MIX_MS + 650;
    plan.steps.forEach((s, i) => {
      at(start + launch[i], () => {
        setLaunched(i + 1);
        serve(orb.current, board.current, balls.current, `${s.board}-${s.slot}`);
      });
      at(start + launch[i] + FLIGHT_MS, () => setLanded(i + 1));
    });
    at(start + total + SETTLE_MS, () => setPhase("end"));

    return () => {
      window.clearInterval(roulette);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [visible, reduced, plan]);

  // The page behind must not scroll, and Escape always leaves.
  useScrollLock();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [onDone]);

  // Keep the keyboard inside: on the dialog during the show, on the way out
  // once there is one.
  useEffect(() => {
    if (phase === "end") action.current?.focus({ preventScroll: true });
    else dialog.current?.focus({ preventScroll: true });
  }, [phase]);

  const current = launched > 0 ? plan.steps[launched - 1] : null;
  // A small draw has the room for bigger names.
  const roomy = plan.boards.length <= 4;
  // One court alone sits in the middle; the organiser's computer has room for more.
  const boardCols =
    plan.boards.length === 1 ? "mx-auto max-w-xs grid-cols-1" : `grid-cols-2 ${me === null && plan.boards.length > 2 ? "lg:grid-cols-3" : ""}`;
  // The whole draw is one match: the organiser gets the court too.
  const only = me === null && plan.boards.length === 1 && plan.boards[0].kind === "court" ? plan.boards[0] : null;
  const sides = only?.slots.flat() ?? [];
  const label = (b: Board) => (b.kind === "group" ? groupName(t, b.group) : b.kind === "court" ? t("t.court", { n: b.court }) : t("reveal.rest"));

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={t("reveal.aria")}
      tabIndex={-1}
      data-phase={phase}
      className="pd-reveal fixed inset-0 z-50 overflow-hidden outline-none"
    >
      <div
        className={`mx-auto flex h-full max-w-xl flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] ${me === null ? "lg:max-w-3xl" : ""}`}
      >
        {phase === "end" && me !== null ? (
          <Mine opening={plan.opening} resting={plan.resting} name={name} photos={photos} />
        ) : phase === "end" && only ? (
          <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto overscroll-contain text-center before:mt-auto before:content-[''] after:mb-auto after:content-['']">
            <h2 role="status" className="text-balance text-3xl font-bold tracking-tight">
              {t("reveal.done")}
            </h2>
            <p className="mt-1.5 text-lg text-pd-ink2">{label(only)}</p>
            <Court
              us={sides.slice(2)}
              them={sides.slice(0, 2)}
              name={name}
              photos={photos}
              neutral
              className="mt-6 h-[min(52dvh,25rem)] shrink-0 max-w-[18.5rem]"
            />
          </div>
        ) : (
          <>
            <div className="pd-reveal-stage relative shrink-0 text-center">
              <div ref={orb} className="relative mx-auto flex h-24 w-24 items-center justify-center">
                <BagOfBalls count={Math.min(12, players.length)} />
                <div className="scale-[1.25]" aria-hidden="true">
                  <ThinkingOrb state={phase === "mix" ? "weaving" : "working"} size={64} theme="light" />
                </div>
              </div>
            </div>

            {phase === "mix" ? (
              <div className="absolute inset-x-6 top-[58dvh] mx-auto max-w-md text-center">
                <p className="text-balance text-lg font-semibold text-pd-ink2">{t("reveal.mixing", { name: title })}</p>
                <p className="mt-2 truncate text-3xl font-bold tracking-tight text-pd-accent" aria-hidden="true">
                  {players[tick % players.length]}
                </p>
              </div>
            ) : (
              <>
                <div className="flex h-[4.5rem] shrink-0 flex-col items-center justify-center text-center" aria-hidden={phase !== "end"}>
                  {phase === "end" && (
                    <h2 role="status" className="pd-reveal-call text-balance text-3xl font-bold tracking-tight">
                      {t("reveal.done")}
                    </h2>
                  )}
                  {phase !== "end" && current && (
                    <div key={launched} className="pd-reveal-call max-w-full">
                      <p className={`line-clamp-2 text-balance text-xl font-bold leading-tight ${current.mine ? "text-pd-accent" : "text-pd-ink"}`}>
                        {current.ids.map(name).join(" / ")}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-pd-muted">
                        {current.mine && `${t("reveal.you")} `}
                        {label(plan.boards[current.board])}
                      </p>
                    </div>
                  )}
                </div>
                <div ref={board} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-hidden={phase !== "end"}>
                  <div className={`grid gap-2 ${boardCols}`}>
                    {plan.boards.map((b, bi) => (
                      <section
                        key={bi}
                        className="pd-rise overflow-hidden rounded-xl border border-pd-line bg-pd-card"
                        style={{ ["--i" as string]: bi }}
                      >
                        <h3 className="border-b border-pd-line bg-pd-sunken/60 px-3 py-1.5 text-sm font-bold">{label(b)}</h3>
                        <ul className="p-1">
                          {b.slots.map((ids, si) => {
                            const step = plan.steps.findIndex((s) => s.board === bi && s.slot === si);
                            const shown = phase === "end" || (step >= 0 && step < landed);
                            const mine = me !== null && ids.includes(me);
                            // The line between the two sides of a match.
                            const net = b.kind === "court" && si === b.slots.length / 2;
                            return (
                              <li
                                key={si}
                                data-slot={`${bi}-${si}`}
                                className={`rounded-md px-2 leading-tight ${roomy ? "py-2 text-base" : "py-1 text-sm"} ${net ? "mt-2.5" : ""} ${shown && mine ? "bg-pd-accent font-bold text-white" : ""}`}
                              >
                                {ids.map((id) => (
                                  <span key={id} className="flex h-[1.4em] items-center">
                                    {shown ? (
                                      <span className="pd-reveal-name block min-w-0 truncate">{name(id)}</span>
                                    ) : (
                                      <span className="block h-1 w-3/5 rounded-full bg-pd-ink/[0.07]" />
                                    )}
                                  </span>
                                ))}
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    ))}
                  </div>
                </div>
              </>
            )}
          </>
        )}

        <div className="mt-auto shrink-0 pt-3 text-center">
          <button
            ref={action}
            type="button"
            onClick={onDone}
            className={
              phase === "end"
                ? "min-h-14 w-full rounded-2xl bg-pd-accent lg:max-w-sm text-lg font-bold text-white active:brightness-95"
                : "min-h-11 rounded-xl px-5 text-sm font-semibold text-pd-muted active:bg-pd-ink/5"
            }
          >
            {phase === "end" ? t(me === null ? "reveal.toTournament" : "reveal.open") : t("creating.skip")}
          </button>
        </div>
      </div>
      <div ref={balls} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" />
    </div>
  );
}

/** Padel balls circling the orb while it shuffles; they fall in as it ends. */
function BagOfBalls({ count }: { count: number }) {
  return (
    <div className="pd-reveal-ring absolute inset-0" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="absolute inset-0" style={{ transform: `rotate(${(360 / count) * i}deg)` }}>
          <span className="pd-reveal-orbiter absolute left-1/2 top-0">
            <span className="pd-reveal-ball block" />
          </span>
        </span>
      ))}
    </div>
  );
}

/** Lobs one ball from the orb to its place on the board. */
function serve(from: HTMLElement | null, board: HTMLElement | null, layer: HTMLElement | null, slot: string) {
  const target = board?.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
  if (!from || !board || !layer || !target || !layer.animate) return;

  // A long board follows the draw down.
  const view = board.getBoundingClientRect();
  let to = target.getBoundingClientRect();
  if (to.bottom > view.bottom || to.top < view.top) {
    board.scrollTop += to.bottom - view.bottom + 72;
    to = target.getBoundingClientRect();
  }
  const a = from.getBoundingClientRect();
  const x0 = a.left + a.width / 2;
  const y0 = a.top + a.height / 2;
  const dx = to.left + 20 - x0;
  const dy = to.top + to.height / 2 - y0;

  // Sideways at a steady pace, up and then down: two elements, one lob.
  const outer = document.createElement("span");
  const ball = document.createElement("span");
  outer.style.cssText = `position:absolute;left:${x0 - 8}px;top:${y0 - 8}px`;
  ball.className = "pd-reveal-ball block";
  outer.append(ball);
  layer.append(outer);
  outer.animate([{ transform: "translateX(0)" }, { transform: `translateX(${dx}px)` }], {
    duration: FLIGHT_MS,
    fill: "forwards",
  });
  ball
    .animate(
      [
        { transform: "translateY(0) scale(0.6)", easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" },
        { transform: "translateY(-46px) scale(1.25)", offset: 0.3, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
        { transform: `translateY(${dy}px) scale(1)` },
      ],
      { duration: FLIGHT_MS, fill: "forwards" },
    )
    .finished.catch(() => undefined)
    .finally(() => outer.remove());
}

/** The last frame: a court from above, me and my partner on the near side. */
function Mine({
  opening,
  resting,
  name,
  photos,
}: {
  opening: Opening | null;
  resting: boolean;
  name: (id: string) => string;
  photos: Record<string, string>;
}) {
  const { t } = usePadel();
  const where = opening
    ? [
        ...(opening.group !== undefined ? [groupName(t, opening.group)] : []),
        t("t.round", { n: opening.round }),
        t("t.court", { n: opening.court }),
      ].join(", ")
    : "";
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto overscroll-contain text-center before:mt-auto before:content-[''] after:mb-auto after:content-['']">
      <div role="status">
        <h2 className="text-balance text-3xl font-bold tracking-tight">{t(opening ? "reveal.first" : "reveal.restFirst")}</h2>
        {opening && <p className="mt-1.5 text-lg text-pd-ink2">{where}</p>}
        {opening && resting && <p className="mt-1 text-pd-muted">{t("reveal.restFirst")}</p>}
      </div>
      {opening && <Court us={opening.us} them={opening.them} name={name} photos={photos} className="mt-6 h-[min(52dvh,25rem)] shrink-0 max-w-[18.5rem]" />}
    </div>
  );
}
