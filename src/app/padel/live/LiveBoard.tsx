"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePadel } from "../ui/PadelProvider";
import { IconExpand, IconTrophy, LogoTile } from "../ui/art";
import { QrCode } from "../ui/QrCode";
import {
  average,
  diff,
  groupTable,
  isScored,
  progress,
  standings,
  winnersOf,
} from "../core/standings.ts";
import {
  bracket,
  champions,
  changedMatches,
  leaders,
  onCourt,
  placementSlots,
  recent,
  undrawn,
  type Leader,
  type LiveSnapshot,
  type Slot,
} from "../core/live.ts";
import {
  isKnockoutFormat,
  isPairFormat,
  type Match,
  type Pair,
  type Round,
  type Tournament,
} from "../core/types.ts";
import { groupName, koKey, feederNames, matchTitle, seedName, seedPlace, slotTitle, throughText } from "../ui/stage.ts";
import { useRuleRows } from "../ui/Rules";
import { goingThrough, koSize, type Seed } from "../core/groups.ts";
import type { Key } from "../ui/i18n.ts";
import { CircularGallery } from "@/components/ui/circular-gallery";

/* The live screen. One tournament, everything about it at a glance, changing
   the moment a score is saved.

   It listens to a Server-Sent Events stream. Each message is the whole
   tournament, so there is nothing to reconcile: the screen just draws what it
   was sent, and lights up whichever scores differ from the last message.

   On a TV or laptop the board fits the screen with no scrolling. A tournament
   too big for one screen gets two pages that take turns every 20 seconds (or
   by arrow key or click). On a phone the same sections stack and scroll. */

type T = (key: Key, vars?: Record<string, string | number>) => string;
type NameOf = (id: string) => string;

const PAGE_MS = 20000;
const FRESH_MS = 9000;

export function LiveBoard({ code }: { code: string }) {
  const { t } = usePadel();
  const [snap, setSnap] = useState<LiveSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [fresh, setFresh] = useState<string[]>([]);
  const previous = useRef<Tournament | null>(null);
  const freshTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let source: EventSource | null = null;
    let poll: number | undefined;

    const take = (s: LiveSnapshot) => {
      if (s.state === "on") {
        const changed = changedMatches(previous.current, s.tournament);
        previous.current = s.tournament;
        if (changed.length) {
          setFresh(changed);
          window.clearTimeout(freshTimer.current);
          freshTimer.current = window.setTimeout(() => setFresh([]), FRESH_MS);
        }
      }
      setSnap(s);
    };

    if (typeof EventSource === "undefined") {
      // Very old browsers: ask every few seconds instead.
      const load = () =>
        fetch(`/api/padel/live/${code}`, { cache: "no-store" })
          .then((r) => r.json() as Promise<LiveSnapshot>)
          .then((s) => {
            setConnected(true);
            take(s);
          })
          .catch(() => setConnected(false));
      load();
      poll = window.setInterval(load, 5000);
    } else {
      source = new EventSource(`/api/padel/live/${code}/stream`);
      source.onopen = () => setConnected(true);
      // The browser reconnects by itself; this only changes the badge.
      source.onerror = () => setConnected(false);
      source.onmessage = (e) => {
        try {
          setConnected(true);
          take(JSON.parse(e.data) as LiveSnapshot);
        } catch {
          // a half-written message; the next one will be whole
        }
      };
    }
    return () => {
      source?.close();
      window.clearInterval(poll);
      window.clearTimeout(freshTimer.current);
    };
  }, [code]);

  useWakeLock(snap?.state === "on");

  if (!snap) {
    return (
      <Shell>
        <Notice title={t("loading")} />
      </Shell>
    );
  }
  if (snap.state === "missing") {
    return (
      <Shell>
        <Notice title={t("live.missing")} hint={t("live.missingHint")} />
      </Shell>
    );
  }
  if (snap.state === "waiting") {
    return (
      <Shell>
        <Notice title={t("live.waiting")} hint={t("live.waitingHint")} name={snap.name} />
      </Shell>
    );
  }
  if (snap.state === "off") {
    return (
      <Shell>
        <Notice
          title={t("live.paused")}
          hint={t("live.pausedHint")}
          name={snap.name}
        />
      </Shell>
    );
  }
  return (
    <Board
      tournament={snap.tournament}
      names={snap.names}
      code={code}
      connected={connected}
      fresh={fresh}
    />
  );
}

/* ── frame ─────────────────────────────────────────────────── */

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="lv relative flex min-h-dvh flex-col overflow-hidden text-pd-ink">
      <div className="lv-court" aria-hidden />
      <div className="relative flex flex-1 flex-col">{children}</div>
    </div>
  );
}

function Notice({
  title,
  hint,
  name,
}: {
  title: string;
  hint?: string;
  name?: string;
}) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
      <LogoTile size={72} float />
      {name && (
        <p className="lv-num text-xl font-semibold uppercase tracking-[0.12em] text-[var(--lv-muted)]">
          {name}
        </p>
      )}
      <h1 className="lv-num text-balance text-4xl font-bold uppercase tracking-wide sm:text-5xl">
        {title}
      </h1>
      {hint && (
        <p className="max-w-md text-pretty text-lg text-[var(--lv-muted)]">
          {hint}
        </p>
      )}
    </main>
  );
}

function useMedia(query: string): boolean {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return match;
}

/** Keeps a TV or phone from dimming while the screen is up. */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock
        .request("screen")
        .then((l) => (lock = l))
        .catch(() => undefined);
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      document.removeEventListener("visibilitychange", ask);
      lock?.release().catch(() => undefined);
    };
  }, [active]);
}

/* ── the board ─────────────────────────────────────────────── */

interface PageDef {
  key: string;
  label: string;
  body: React.ReactNode;
}

function Board({
  tournament: x,
  names,
  code,
  connected,
  fresh,
}: {
  tournament: Tournament;
  names: Record<string, string>;
  code: string;
  connected: boolean;
  fresh: string[];
}) {
  const { t } = usePadel();
  const nameOf = useCallback<NameOf>((id) => names[id] ?? "?", [names]);
  const fit = useMedia("(min-width: 1024px) and (min-height: 560px)");
  const freshSet = useMemo(() => new Set(fresh), [fresh]);
  const lead = useMemo(() => leaders(x), [x]);
  const p = progress(x);
  const winners =
    x.status === "finished" ? winnersOf(x) : champions(x);

  const freshMatch = useMemo(() => {
    for (const r of x.rounds)
      for (const m of r.matches) if (freshSet.has(m.id)) return { m, r };
    return null;
  }, [x, freshSet]);

  // Once it is over nothing is on court: on the TV the winners' photo takes
  // that place, and the rules make way for it.
  const portrait = fit && winners && x.winnersPhoto && (
    <WinnersPanel ids={winners} nameOf={nameOf} photo={x.winnersPhoto} />
  );
  const court = portrait || (
    <OnCourt x={x} nameOf={nameOf} fresh={freshSet} />
  );
  const highlights = <Highlights x={x} lead={lead} nameOf={nameOf} />;
  // On the TV, highlights take whatever height is left and shed detail to fit it.
  const fitHighlights = (
    <Shed watch={x}>
      {(level) => (
        <Highlights x={x} lead={lead} nameOf={nameOf} level={level} />
      )}
    </Shed>
  );
  const groupsFmt = x.format === "groups";
  const firstKo = koSize(x);
  const biggestGroup = Math.max(0, ...(x.groups ?? []).map((g) => g.length));
  const lines = groupsFmt ? 0 : standings(x).lines.length;

  const placesPage = (others: Slot[]): PageDef => ({
        key: "places",
        label: t("live.places"),
        body: (
          <div className="grid h-full grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)] gap-[1.4em]">
            <Column>
              <section>
                <Heading>{t("live.places")}</Heading>
                <div className="grid grid-cols-2 gap-x-[1.4em] gap-y-[1em]">
                  {others.map((s) => (
                    <PlaceMatch key={`${s.ko}-${s.place}-${s.index}`} slot={s} nameOf={nameOf} fresh={freshSet} />
                  ))}
                </div>
              </section>
            </Column>
            <Column>
              {court}
              {fitHighlights}
            </Column>
          </div>
        ),
      });

  // What goes on screen, and whether it takes one page or two.
  const pages: PageDef[] = [];
  if (x.format === "knockout") {
    // One match for third fits under the final. Playing for every place is a
    // page of its own.
    const others = placementSlots(x);
    const apart = others.length > 2;
    pages.push({
      key: "all",
      label: t("t.knockout"),
      body: (
        <div className="grid h-full grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)] gap-[1.4em]">
          <Column>
            <Bracket x={x} nameOf={nameOf} fresh={freshSet} places={!apart} />
          </Column>
          <Column>
            {court}
            {fitHighlights}
          </Column>
        </div>
      ),
    });
    if (apart)
      pages.push(placesPage(others));
  } else if (groupsFmt) {
    const groupsBlock = <GroupTables x={x} nameOf={nameOf} />;
    // Straight finals for every place: past two they take a page of their own.
    const others = placementSlots(x);
    const apart = others.length > 2;
    const bracketBlock = <Bracket x={x} nameOf={nameOf} fresh={freshSet} places={!apart} />;
    if ((x.groups?.length ?? 0) <= 2 && firstKo <= 4 && biggestGroup <= 6) {
      pages.push({
        key: "all",
        label: t("t.groupStage"),
        body: (
          <div className="grid h-full grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)_minmax(0,1fr)] gap-[1.4em]">
            <Column>{groupsBlock}</Column>
            <Column>{bracketBlock}</Column>
            <Column>
              {court}
              {fitHighlights}
            </Column>
          </div>
        ),
      });
    } else {
      const side = (
        <Column>
          {court}
          {fitHighlights}
        </Column>
      );
      const koStarted = x.rounds.some((r) => r.ko);
      const groupsPage = {
        key: "groups",
        label: t("t.groupStage"),
        body: (
          <div className="grid h-full grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)] gap-[1.4em]">
            <Column>{groupsBlock}</Column>
            {side}
          </div>
        ),
      };
      const koPage = {
        key: "knockout",
        label: t("t.knockout"),
        body: (
          <div className="grid h-full grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)] gap-[1.4em]">
            <Column>{bracketBlock}</Column>
            {side}
          </div>
        ),
      };
      // Once the knockout is under way it is what people want to see first.
      pages.push(...(koStarted ? [koPage, groupsPage] : [groupsPage, koPage]));
    }
    if (apart) pages.push(placesPage(others));
  } else {
    const big = lines > 12 || x.courts > 3;
    const table = <Standings x={x} nameOf={nameOf} split={lines > 12} />;
    if (!big) {
      pages.push({
        key: "all",
        label: t("live.standings"),
        body: (
          <div className="grid h-full grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.85fr)] gap-[1.4em]">
            <Column>{table}</Column>
            <Column>{court}</Column>
            <Column>
              {fitHighlights}
            </Column>
          </div>
        ),
      });
    } else {
      pages.push(
        {
          key: "table",
          label: t("live.standings"),
          body: (
            <div className="grid h-full grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)] gap-[1.4em]">
              <Column>{table}</Column>
              <Column>
                {portrait}
                {fitHighlights}
              </Column>
            </div>
          ),
        },
      );
      if (!portrait) pages.push(
        {
          key: "court",
          label: t("live.now"),
          body: (
            <div className="grid h-full grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)] gap-[1.4em]">
              <Column>
                <OnCourt x={x} nameOf={nameOf} fresh={freshSet} wide />
              </Column>
              <Column>
                {fitHighlights}
              </Column>
            </div>
          ),
        },
      );
    }
  }

  return (
    <div
      className={`lv relative flex min-h-dvh flex-col text-pd-ink ${fit ? "lv--fit h-dvh overflow-hidden" : ""}`}
    >
      <div className="lv-court" aria-hidden />
      <Header
        x={x}
        code={code}
        connected={connected}
        scored={p.scored}
        total={p.total + undrawn(x)}
        fit={fit}
      />
      {freshMatch && (
        <Toast
          key={fresh.join()}
          m={freshMatch.m}
          r={freshMatch.r}
          nameOf={nameOf}
        />
      )}
      {winners && !portrait && (
        <ChampionBanner
          ids={winners}
          nameOf={nameOf}
          photo={x.winnersPhoto}
        />
      )}
      {fit ? (
        <>
          {!portrait && <RulesStrip x={x} />}
          <Pages pages={pages} />
          <Recent x={x} nameOf={nameOf} fit />
        </>
      ) : (
        <main className="relative flex flex-col gap-8 px-4 pb-10 pt-4">
          {court}
          <Recent x={x} nameOf={nameOf} fit={false} />
          <RulesPanel x={x} />
          {isKnockoutFormat(x.format) ? (
            <>
              {groupsFmt && <GroupTables x={x} nameOf={nameOf} />}
              <Bracket x={x} nameOf={nameOf} fresh={freshSet} stacked />
            </>
          ) : (
            <Standings x={x} nameOf={nameOf} split={false} />
          )}
          {highlights}
          <PhoneFooter code={code} />
        </main>
      )}
    </div>
  );
}

function Column({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-[1.4em]">{children}</div>
  );
}

const SHED_MAX = 4;

/** Fills the rest of a column. If what it holds runs past the bottom, it
    asks for the next, shorter version (level 1, 2, …) until it fits. */
function Shed({
  watch,
  children,
}: {
  watch: unknown;
  children: (level: number) => React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [level, setLevel] = useState(0);
  const [, recheck] = useState(0);

  // New data: start again from the full version.
  useEffect(() => setLevel(0), [watch]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let h = el.clientHeight;
    const ro = new ResizeObserver(() => {
      if (el.clientHeight !== h) {
        // More or less room: start again.
        h = el.clientHeight;
        setLevel(0);
      } else {
        // The content changed size (a late web font, say): measure again.
        recheck((n) => n + 1);
      }
    });
    ro.observe(el);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && level < SHED_MAX && el.scrollHeight > el.clientHeight + 1)
      setLevel(level + 1);
  });

  return (
    <div ref={box} className="min-h-0 flex-1 overflow-hidden">
      <div ref={inner}>{level < SHED_MAX && children(level)}</div>
    </div>
  );
}

/** One page at a time, taking turns; a single page just sits there. */
function Pages({ pages }: { pages: PageDef[] }) {
  const { t } = usePadel();
  const [i, setI] = useState(0);
  const [cycle, setCycle] = useState(0);
  const count = pages.length;
  const index = i % count;

  useEffect(() => {
    if (count < 2) return;
    const id = window.setTimeout(() => {
      setI((n) => (n + 1) % count);
      setCycle((c) => c + 1);
    }, PAGE_MS);
    return () => window.clearTimeout(id);
  }, [count, cycle]);

  useEffect(() => {
    if (count < 2) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      setI((n) => (n + (e.key === "ArrowRight" ? 1 : count - 1)) % count);
      setCycle((c) => c + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count]);

  const page = pages[index];
  return (
    <main className="relative flex min-h-0 flex-1 flex-col px-[1.8em] pb-[1.2em] pt-[1.2em]">
      <div key={page.key} className="lv-page min-h-0 flex-1">
        {page.body}
      </div>
      {count > 1 && (
        <nav
          className="mt-[1em] flex items-center justify-center gap-[0.8em]"
          aria-label={t("live.page", { n: index + 1, total: count })}
        >
          {pages.map((pg, n) => (
            <button
              key={pg.key}
              type="button"
              onClick={() => {
                setI(n);
                setCycle((c) => c + 1);
              }}
              aria-current={n === index ? "page" : undefined}
              className={`relative overflow-hidden rounded-full px-[1em] py-[0.35em] text-[0.85em] font-semibold uppercase tracking-[0.12em] ${
                n === index
                  ? "bg-pd-ink/[0.07] text-pd-ink"
                  : "text-[var(--lv-muted)] hover:text-pd-ink"
              }`}
            >
              {pg.label}
              {n === index && (
                <span
                  key={cycle}
                  className="lv-timer absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[var(--pd-ball)]"
                  style={{ ["--lv-page-ms" as string]: `${PAGE_MS}ms` }}
                  aria-hidden
                />
              )}
            </button>
          ))}
        </nav>
      )}
    </main>
  );
}

/* ── header ────────────────────────────────────────────────── */

function Header({
  x,
  code,
  connected,
  scored,
  total,
  fit,
}: {
  x: Tournament;
  code: string;
  connected: boolean;
  scored: number;
  total: number;
  fit: boolean;
}) {
  const { t } = usePadel();
  const [url, setUrl] = useState("");
  const [full, setFull] = useState(false);
  useEffect(() => {
    setUrl(`${window.location.origin}/p/${code}`);
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, [code]);
  const pct = total ? Math.round((scored / total) * 100) : 0;
  const units = isPairFormat(x.format)
    ? (x.teams?.length ?? 0)
    : x.playerIds.length;

  return (
    <header className="relative flex items-center gap-[1.2em] border-b border-[var(--lv-rule)] px-4 py-3 lg:px-[1.8em] lg:py-[1em]">
      <LogoTile size={fit ? 52 : 40} />
      <div className="min-w-0 flex-1">
        <h1 className="lv-num line-clamp-2 text-xl font-bold uppercase leading-tight tracking-wide lg:truncate lg:text-[2.1em] lg:leading-none">
          {x.name}
        </h1>
        <p className="mt-1 truncate text-sm text-[var(--lv-muted)] lg:mt-[0.35em] lg:text-[0.95em]">
          {t(`format.${x.format}`)} ·{" "}
          {isPairFormat(x.format)
            ? t("live.pairs", { n: units })
            : t("home.players", { n: units })}
        </p>
      </div>

      <div className="hidden w-[16em] shrink-0 lg:block">
        <p className="flex items-baseline justify-between text-[0.85em] text-[var(--lv-muted)]">
          <span>{t("live.progress", { scored, total })}</span>
          <span className="lv-num font-semibold text-pd-ink">{pct}%</span>
        </p>
        <div className="mt-[0.4em] h-[0.45em] overflow-hidden rounded-full bg-pd-ink/[0.07]">
          <div
            className="h-full rounded-full bg-[var(--pd-ball)] transition-[width] duration-700"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <LiveBadge connected={connected} finished={x.status === "finished"} />

      {fit && url && (
        <div className="flex shrink-0 items-center gap-[0.8em] border-l border-[var(--lv-rule)] pl-[1.2em]">
          <div className="text-right">
            <p className="text-[0.8em] uppercase tracking-[0.14em] text-[var(--lv-muted)]">
              {t("live.follow")}
            </p>
            <p className="lv-num mt-[0.15em] text-[1.05em] font-semibold">
              {url.replace(/^https?:\/\//, "")}
            </p>
          </div>
          <QrCode
            value={url}
            label={t("live.scan")}
            className="w-[4.6em] rounded-lg"
          />
          {!full &&
            typeof document !== "undefined" &&
            document.fullscreenEnabled && (
              <button
                type="button"
                onClick={() =>
                  document.documentElement
                    .requestFullscreen()
                    .catch(() => undefined)
                }
                aria-label={t("live.fullscreen")}
                title={t("live.fullscreen")}
                className="flex h-[2.6em] w-[2.6em] items-center justify-center rounded-lg text-[var(--lv-muted)] hover:bg-pd-ink/[0.07] hover:text-pd-ink"
              >
                <IconExpand size={20} />
              </button>
            )}
        </div>
      )}
      <div
        className="absolute inset-x-0 bottom-0 h-[3px] bg-pd-ink/5 lg:hidden"
        aria-hidden
      >
        <div
          className="h-full bg-[var(--pd-ball)]"
          style={{ width: `${pct}%` }}
        />
      </div>
    </header>
  );
}

function LiveBadge({
  connected,
  finished,
}: {
  connected: boolean;
  finished: boolean;
}) {
  const { t } = usePadel();
  if (finished) {
    return (
      <span className="lv-num shrink-0 rounded-full bg-pd-ink/[0.07] px-3 py-1 text-sm font-bold uppercase tracking-[0.14em] text-[var(--lv-muted)] lg:text-[0.9em]">
        {t("t.finished")}
      </span>
    );
  }
  return (
    <span
      role="status"
      className={`lv-num flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-sm font-bold uppercase tracking-[0.14em] lg:text-[0.9em] ${
        connected
          ? "bg-[var(--pd-ball)] text-[var(--pd-navy)]"
          : "bg-pd-ink/[0.07] text-[var(--lv-muted)]"
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${connected ? "pd-live-dot bg-[var(--pd-navy)]" : "bg-[var(--lv-muted)]"}`}
        aria-hidden
      />
      {connected ? t("live.badge") : t("live.reconnecting")}
    </span>
  );
}

function PhoneFooter({ code }: { code: string }) {
  const { t } = usePadel();
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${window.location.origin}/p/${code}`), [code]);
  if (!url) return null;
  return (
    <footer className="flex items-center gap-4 border-t border-[var(--lv-rule)] pt-6">
      <QrCode value={url} label={t("live.scan")} className="w-24 shrink-0" />
      <div className="min-w-0">
        <p className="text-sm text-[var(--lv-muted)]">{t("live.follow")}</p>
        <p className="lv-num break-all text-lg font-semibold">
          {url.replace(/^https?:\/\//, "")}
        </p>
      </div>
    </footer>
  );
}

/* ── a result just came in ─────────────────────────────────── */

function Toast({ m, r, nameOf }: { m: Match; r: Round; nameOf: NameOf }) {
  const { t } = usePadel();
  const [show, setShow] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setShow(false), 6500);
    return () => window.clearTimeout(id);
  }, []);
  if (!show) return null;
  const a = m.scoreA as number;
  const b = m.scoreB as number;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-30 flex justify-center px-3 pt-3"
      role="status"
      aria-live="polite"
    >
      <div className="lv-toast flex max-w-full items-center gap-[0.9em] rounded-2xl bg-[var(--pd-ball)] px-[1.2em] py-[0.7em] text-[var(--pd-navy)] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.8)] lg:text-[1.1em]">
        <span className="lv-num shrink-0 text-[0.8em] font-bold uppercase tracking-[0.14em]">
          {t("live.updated")}
        </span>
        <span className="min-w-0 truncate font-semibold">
          {m.a.map(nameOf).join(" / ")}{" "}
          <span className="lv-num font-bold">
            {a}–{b}
          </span>{" "}
          {m.b.map(nameOf).join(" / ")}
        </span>
        <span className="hidden shrink-0 text-[0.85em] opacity-70 sm:inline">
          {t("t.court", { n: m.court })} · {matchTitle(t, r, m)}
        </span>
      </div>
    </div>
  );
}

function ChampionBanner({
  ids,
  nameOf,
  photo,
}: {
  ids: string[];
  nameOf: NameOf;
  photo?: string;
}) {
  const { t } = usePadel();
  if (photo) {
    return (
      <div className="relative mx-4 mt-4 overflow-hidden rounded-2xl bg-[var(--pd-ball)] text-[var(--pd-navy)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- already the right size, from our own store */}
        <img
          src={`/api/padel/photo/${photo}`}
          alt=""
          className="aspect-square w-full object-cover"
        />
        <div className="min-w-0 px-4 py-3">
          <p className="lv-num flex items-center gap-[0.5em] text-base font-bold">
            <IconTrophy size={24} className="shrink-0" />
            {t(ids.length > 1 ? "win.champions" : "win.first")}
          </p>
          {ids.map((id) => (
            <p
              key={id}
              className="lv-num break-words text-3xl font-bold uppercase leading-tight"
            >
              {nameOf(id)}
            </p>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="relative mx-4 mt-4 flex items-center justify-center gap-[1em] rounded-2xl bg-[var(--pd-ball)] px-[1.4em] py-[0.8em] text-[var(--pd-navy)] lg:mx-[1.8em] lg:mt-[1em]">
      <IconTrophy size={34} className="shrink-0" />
      <p className="lv-num text-sm font-bold uppercase tracking-[0.16em] lg:text-[1em]">
        {t(ids.length > 1 ? "t.champions" : "t.champion")}
      </p>
      <p className="lv-num min-w-0 truncate text-2xl font-bold uppercase lg:text-[2em]">
        {ids.map(nameOf).join(" / ")}
      </p>
    </div>
  );
}

function WinnersPanel({
  ids,
  nameOf,
  photo,
}: {
  ids: string[];
  nameOf: NameOf;
  photo: string;
}) {
  const { t } = usePadel();
  return (
    <section className="relative aspect-[5/4] max-h-[72%] w-full shrink-0 overflow-hidden rounded-2xl bg-[#061241] text-white">
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size, from our own store */}
      <img
        src={`/api/padel/photo/${photo}`}
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-[50%_30%]"
      />
      <div className="absolute inset-x-0 bottom-0 bg-[linear-gradient(180deg,rgba(6,18,65,0)_0%,rgba(6,18,65,0.82)_45%,rgba(6,18,65,0.95)_100%)] px-[1.1em] pb-[0.8em] pt-[3em]">
        <h2 className="lv-num flex items-center gap-[0.5em] text-[1.1em] font-bold">
          <IconTrophy size={22} className="shrink-0" />
          {t(ids.length > 1 ? "win.champions" : "win.first")}
        </h2>
        {ids.map((id) => (
          <p
            key={id}
            className="lv-num truncate text-[1.9em] font-bold uppercase leading-[1.15]"
          >
            {nameOf(id)}
          </p>
        ))}
      </div>
    </section>
  );
}

/* ── sections ──────────────────────────────────────────────── */

function Heading({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="mb-[0.7em] flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 className="lv-num text-lg font-bold uppercase tracking-[0.1em] text-pd-ink lg:text-[1.15em]">
        {children}
      </h2>
      {aside && (
        <span className="text-sm text-[var(--lv-muted)] lg:text-[0.9em]">
          {aside}
        </span>
      )}
    </div>
  );
}

const sideNames = (ids: readonly string[], nameOf: NameOf) =>
  ids.map(nameOf).join(" / ");

function OnCourt({
  x,
  nameOf,
  fresh,
  wide = false,
}: {
  x: Tournament;
  nameOf: NameOf;
  fresh: Set<string>;
  wide?: boolean;
}) {
  const { t } = usePadel();
  const { now, next } = onCourt(x);
  const label = (r: Round) =>
    r.ko ? t(koKey(r.ko)) : t("t.round", { n: r.n });

  if (!now) {
    const waiting = x.format === "mexicano" && x.status === "active";
    return (
      <section>
        <Heading>{t("live.now")}</Heading>
        <p className="rounded-2xl border border-[var(--lv-rule)] px-[1.1em] py-[1em] text-[var(--lv-muted)]">
          {waiting ? t("live.waitDraw") : t("live.allPlayed")}
        </p>
      </section>
    );
  }
  const compact = !wide && now.matches.length > 3;
  return (
    <section className="min-h-0">
      <Heading aside={label(now)}>{t("live.now")}</Heading>
      <ul
        className={
          wide
            ? "grid grid-cols-2 gap-[0.8em] xl:grid-cols-3"
            : "flex flex-col gap-[0.6em]"
        }
      >
        {now.matches.map((m) => (
          <li key={m.id}>
            <CourtCard
              m={m}
              stage={now.ko && now.matches.some((y) => y.place) ? matchTitle(t, now, m) : undefined}
              nameOf={nameOf}
              fresh={fresh.has(m.id)}
              compact={compact}
            />
          </li>
        ))}
      </ul>
      {/* With fixed pairs everyone not on court is resting: no news there. */}
      {now.byes.length > 0 && !isPairFormat(x.format) && (
        <p className="mt-[0.6em] text-[0.9em] text-[var(--lv-muted)]">
          <span className="font-semibold text-pd-ink2">{t("t.resting")}:</span>{" "}
          {now.byes.map(nameOf).join(", ")}
        </p>
      )}
      {next && (
        <div className="mt-[1em]">
          <p className="mb-[0.4em] text-[0.8em] font-semibold uppercase tracking-[0.14em] text-[var(--lv-muted)]">
            {t("live.next")} · {label(next)}
          </p>
          <ul className="flex flex-col gap-[0.25em] text-[0.92em]">
            {next.matches.slice(0, wide ? 12 : 4).map((m) => (
              <li
                key={m.id}
                className="flex items-center gap-[0.6em] text-pd-ink2"
              >
                <span className="lv-num w-[2.2em] shrink-0 text-[var(--lv-muted)]">
                  C{m.court}
                </span>
                <span className="min-w-0 truncate">
                  {sideNames(m.a, nameOf)}{" "}
                  <span className="text-[var(--lv-muted)]">vs</span>{" "}
                  {sideNames(m.b, nameOf)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function CourtCard({
  m,
  stage,
  nameOf,
  fresh,
  compact,
}: {
  m: Match;
  /** What it is for, when its round holds more than one kind of match. */
  stage?: string;
  nameOf: NameOf;
  fresh: boolean;
  compact: boolean;
}) {
  const { t } = usePadel();
  const scored = isScored(m);
  const aWon = scored && (m.scoreA as number) > (m.scoreB as number);
  const bWon = scored && (m.scoreB as number) > (m.scoreA as number);
  const row = (ids: readonly string[], score: number | null, won: boolean) => (
    <div className="flex items-center gap-[0.6em]">
      <span
        className={`min-w-0 flex-1 truncate ${won ? "font-bold text-pd-ink" : scored ? "text-[var(--lv-muted)]" : "text-pd-ink"}`}
      >
        {sideNames(ids, nameOf)}
      </span>
      <span
        className={`lv-num w-[1.9em] shrink-0 text-right font-bold ${compact ? "text-[1.25em]" : "text-[1.7em]"} leading-none ${
          won
            ? "text-[var(--pd-ball)]"
            : scored
              ? "text-[var(--lv-muted)]"
              : "text-pd-faint"
        }`}
      >
        {score ?? "–"}
      </span>
    </div>
  );
  return (
    <div
      className={`relative rounded-xl border px-[0.9em] ${compact ? "py-[0.45em]" : "py-[0.7em]"} ${
        fresh
          ? "lv-fresh border-[var(--pd-ball)]"
          : scored
            ? "border-[var(--lv-rule)] bg-pd-card"
            : "border-pd-line-strong bg-pd-card shadow-[var(--pd-shadow)]"
      }`}
    >
      <div className="mb-[0.3em] flex items-center justify-between text-[0.75em] font-semibold uppercase tracking-[0.14em] text-[var(--lv-muted)]">
        <span>
          {t("t.court", { n: m.court })}
          {m.group !== undefined && <span> · {groupName(t, m.group)}</span>}
          {stage && <span className="text-pd-ink2"> · {stage}</span>}
        </span>
        {fresh && (
          <span className="text-[var(--pd-ball)]">{t("live.new")}</span>
        )}
      </div>
      <div className={compact ? "space-y-[0.1em]" : "space-y-[0.3em]"}>
        {row(m.a, m.scoreA, aWon)}
        {row(m.b, m.scoreB, bWon)}
      </div>
    </div>
  );
}

/** Groups format: one compact table per group, the pairs going through marked. */
function GroupTables({ x, nameOf }: { x: Tournament; nameOf: NameOf }) {
  const { t } = usePadel();
  const on = goingThrough(x);
  const groups = x.groups ?? [];
  return (
    <section className="min-h-0">
      <Heading aside={throughText(t, x)}>
        {t("t.groupStage")}
      </Heading>
      <div
        className={`grid gap-[1em] ${groups.length > 4 ? "lg:grid-cols-3" : groups.length > 2 ? "lg:grid-cols-2" : ""}`}
      >
        {groups.map((_, g) => (
          <table
            key={g}
            className="w-full table-fixed border-separate border-spacing-0 overflow-hidden rounded-xl border border-[var(--lv-rule)] bg-pd-card"
          >
            <caption className="sr-only">{groupName(t, g)}</caption>
            <thead>
              <tr className="bg-pd-ink/5 text-[0.75em] uppercase tracking-[0.12em] text-[var(--lv-muted)]">
                <th
                  scope="col"
                  className="w-[3.2em] py-[0.45em] pl-[0.7em] text-left font-semibold"
                >
                  <span className="lv-num text-[1.3em] font-bold text-pd-ink">
                    {String.fromCharCode(65 + g)}
                  </span>
                </th>
                <th scope="col" className="py-[0.45em] text-left font-semibold">
                  {t("col.team")}
                </th>
                <th scope="col" className="w-[2.4em] text-center font-semibold">
                  {t("col.played")}
                </th>
                <th scope="col" className="w-[2.4em] text-center font-semibold">
                  {t("col.won")}
                </th>
                <th
                  scope="col"
                  className="w-[3.4em] pr-[0.7em] text-right font-semibold"
                >
                  {t("col.diff")}
                </th>
              </tr>
            </thead>
            <tbody>
              {groupTable(x, g).map((l, i) => {
                const through = on.has(l.key);
                return (
                  <tr key={l.key} className="border-t border-[var(--lv-rule)]">
                    <td className="py-[0.4em] pl-[0.7em]">
                      <span
                        className={`lv-num inline-flex h-[1.6em] w-[1.6em] items-center justify-center rounded-md text-[0.9em] font-bold ${
                          through
                            ? "bg-[var(--pd-ball)] text-[var(--pd-navy)]"
                            : "text-[var(--lv-muted)]"
                        }`}
                      >
                        {i + 1}
                      </span>
                    </td>
                    <td
                      className={`truncate py-[0.4em] pr-[0.4em] ${through ? "font-semibold text-pd-ink" : "text-pd-ink2"}`}
                    >
                      {sideNames(l.ids, nameOf)}
                    </td>
                    <td className="lv-num text-center text-[var(--lv-muted)]">
                      {l.played}
                    </td>
                    <td className="lv-num text-center font-bold text-[var(--pd-ball)]">
                      {l.won}
                    </td>
                    <td className="lv-num pr-[0.7em] text-right text-[var(--lv-muted)]">
                      {diff(l) > 0 ? "+" : ""}
                      {diff(l)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))}
      </div>
    </section>
  );
}

/** Americano, Mexicano, fixed teams: the table, in two columns when long. */
function Standings({
  x,
  nameOf,
  split,
}: {
  x: Tournament;
  nameOf: NameOf;
  split: boolean;
}) {
  const { t } = usePadel();
  const { lines, byAverage } = standings(x, nameOf);
  const teams = isPairFormat(x.format);
  const half = split ? Math.ceil(lines.length / 2) : lines.length;
  const parts = split ? [lines.slice(0, half), lines.slice(half)] : [lines];

  return (
    <section className="min-h-0">
      <Heading aside={byAverage ? t("col.avg") : undefined}>
        {t("live.standings")}
      </Heading>
      <div className={`grid gap-[1em] ${split ? "grid-cols-2" : ""}`}>
        {parts.map((part, pi) => (
          <table
            key={pi}
            className="w-full table-fixed border-separate border-spacing-0 overflow-hidden rounded-xl border border-[var(--lv-rule)] bg-pd-card"
          >
            <thead>
              <tr className="bg-pd-ink/5 text-[0.75em] uppercase tracking-[0.12em] text-[var(--lv-muted)]">
                <th
                  scope="col"
                  className="w-[3em] py-[0.5em] pl-[0.7em] text-left font-semibold"
                >
                  #
                </th>
                <th scope="col" className="py-[0.5em] text-left font-semibold">
                  {t(teams ? "col.team" : "col.player")}
                </th>
                <th scope="col" className="w-[2.4em] text-center font-semibold">
                  {t("col.played")}
                </th>
                <th scope="col" className="w-[2.4em] text-center font-semibold">
                  {t("col.won")}
                </th>
                <th scope="col" className="w-[3.4em] text-center font-semibold">
                  {t("col.diff")}
                </th>
                {!teams && (
                  <th
                    scope="col"
                    className="w-[3.8em] pr-[0.7em] text-right font-semibold text-pd-ink"
                  >
                    {t(byAverage ? "col.avg" : "col.points")}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {part.map((l, i) => {
                const place = (pi === 0 ? 0 : half) + i + 1;
                const top = place <= 3 && l.played > 0;
                return (
                  <tr key={l.key}>
                    <td className="border-t border-[var(--lv-rule)] py-[0.42em] pl-[0.7em]">
                      <span
                        className={`lv-num inline-flex h-[1.6em] w-[1.6em] items-center justify-center rounded-md text-[0.9em] font-bold ${
                          place === 1 && top
                            ? "bg-[var(--pd-ball)] text-[var(--pd-navy)]"
                            : top
                              ? "bg-pd-ink/[0.07] text-pd-ink"
                              : "text-[var(--lv-muted)]"
                        }`}
                      >
                        {place}
                      </span>
                    </td>
                    <td
                      className={`truncate border-t border-[var(--lv-rule)] py-[0.42em] pr-[0.4em] ${top ? "font-semibold text-pd-ink" : "text-pd-ink2"}`}
                    >
                      {sideNames(l.ids, nameOf)}
                    </td>
                    <td className="lv-num border-t border-[var(--lv-rule)] text-center text-[var(--lv-muted)]">
                      {l.played}
                    </td>
                    <td
                      className={`lv-num border-t border-[var(--lv-rule)] text-center ${teams ? "font-bold text-[var(--pd-ball)]" : "text-[var(--lv-muted)]"}`}
                    >
                      {l.won}
                    </td>
                    <td className="lv-num border-t border-[var(--lv-rule)] text-center text-[var(--lv-muted)]">
                      {diff(l) > 0 ? "+" : ""}
                      {diff(l)}
                    </td>
                    {!teams && (
                      <td className="lv-num border-t border-[var(--lv-rule)] pr-[0.7em] text-right text-[1.2em] font-bold text-[var(--pd-ball)]">
                        {byAverage ? average(l).toFixed(1) : l.pointsFor}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))}
      </div>
    </section>
  );
}

/** On the TV: the rules in one band under the header, the same on every page,
    so they never compete with the matches for room. */
function RulesStrip({ x }: { x: Tournament }) {
  const { t } = usePadel();
  const rows = useRuleRows()(x);
  return (
    <section
      aria-label={t("rules.title")}
      className="relative mx-[1.8em] mt-[1em] flex shrink-0 items-center gap-[1.4em] rounded-xl border border-[var(--lv-rule)] bg-pd-card px-[1.1em] py-[0.55em]"
    >
      <h2 className="lv-num shrink-0 font-bold uppercase tracking-[0.1em] text-[var(--pd-ball)]">{t("rules.title")}</h2>
      <dl className="flex min-w-0 flex-1 flex-wrap gap-x-[2.6em] gap-y-[0.2em]">
        {rows.map((r) => (
          <div key={r.key} className="leading-tight">
            <dt className="text-[0.75em] text-[var(--lv-muted)]">{r.label}</dt>
            <dd className="font-semibold">{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The same on a phone. */
function RulesPanel({ x }: { x: Tournament }) {
  const { t } = usePadel();
  const rows = useRuleRows()(x);
  return (
    <section className="shrink-0">
      <Heading>{t("rules.title")}</Heading>
      <dl className="rounded-xl border border-[var(--lv-rule)] bg-pd-card px-[0.9em] py-[0.35em]">
        {rows.map((r) => (
          <div key={r.key} className="flex items-baseline justify-between gap-[1em] py-[0.28em] leading-snug">
            <dt className="shrink-0 text-[0.9em] text-[var(--lv-muted)]">{r.label}</dt>
            <dd className="text-right font-semibold">{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ── the bracket ───────────────────────────────────────────── */

/* Champions League style: the first knockout round split down the middle, the
   top half running left to right and the bottom half right to left, meeting
   at the final in the centre. On a phone it is a plain list, round by round. */
function Bracket({
  x,
  nameOf,
  fresh,
  stacked = false,
  places = true,
}: {
  x: Tournament;
  nameOf: NameOf;
  fresh: Set<string>;
  stacked?: boolean;
  /** Whether to add the matches for the places below the final. */
  places?: boolean;
}) {
  const { t } = usePadel();
  const rounds = bracket(x);
  if (!rounds.length) return null;
  // Only worth saying once a pair holds one of the places.
  const hasSeeds = rounds[0].some((s) => s.seeds?.some((x) => x.holder));
  const others = places ? placementSlots(x) : [];
  const placeMatch = (s: Slot) => <PlaceMatch key={`${s.ko}-${s.place}-${s.index}`} slot={s} nameOf={nameOf} fresh={fresh} />;

  if (stacked) {
    return (
      <section>
        <Heading>{t("t.knockout")}</Heading>
        <div className="flex flex-col gap-5">
          {rounds.map((r) => (
            <div key={r[0].ko}>
              <p className="lv-num mb-2 text-sm font-bold uppercase tracking-[0.14em] text-[var(--pd-ball)]">
                {t(koKey(r[0].ko))}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {r.map((s) => (
                  <BracketMatch
                    key={s.index}
                    slot={s}
                    nameOf={nameOf}
                    fresh={!!s.match && fresh.has(s.match.id)}
                  />
                ))}
              </div>
            </div>
          ))}
          {others.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{others.map(placeMatch)}</div>}
        </div>
        {hasSeeds && (
          <p className="mt-3 text-sm text-[var(--lv-muted)]">
            {t("live.ifNow")}
          </p>
        )}
      </section>
    );
  }

  const final = rounds[rounds.length - 1][0];
  const before = rounds.slice(0, -1);
  const left = before.map((r) => r.slice(0, r.length / 2));
  const right = before.map((r) => r.slice(r.length / 2));
  const label =
    "lv-num mb-[0.4em] h-[1.4em] truncate text-center text-[0.8em] font-bold uppercase tracking-[0.14em] text-[var(--lv-muted)]";
  const col = (slots: Slot[], key: string) => (
    <div key={key} className="flex min-w-0 flex-1 flex-col">
      <p className={label}>{t(koKey(slots[0].ko))}</p>
      {slots.map((s) => (
        <div key={s.index} className="flex flex-1 items-center">
          <BracketMatch
            slot={s}
            nameOf={nameOf}
            fresh={!!s.match && fresh.has(s.match.id)}
          />
        </div>
      ))}
    </div>
  );
  const joints = (from: number, side: "l" | "r", key: string) => (
    <div key={key} className="flex w-[1.8em] shrink-0 flex-col" aria-hidden>
      <p className={label} />
      {from === 1 ? (
        <div className="lv-joint">
          <div className="lv-joint__out inset-x-0" />
        </div>
      ) : (
        Array.from({ length: from / 2 }, (_, j) => (
          <div key={j} className="lv-joint">
            <div className={`lv-joint__elbow lv-joint__elbow--${side}`} />
            <div
              className={`lv-joint__out w-1/2 ${side === "l" ? "right-0" : "left-0"}`}
            />
          </div>
        ))
      )}
    </div>
  );

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <Heading aside={hasSeeds ? t("live.ifNow") : undefined}>
        {t("t.knockout")}
      </Heading>
      <div className="flex min-h-[16em] flex-1 items-stretch">
        {left.map((slots, i) => (
          <Fragment key={"l" + i}>
            {col(slots, "lc" + i)}
            {joints(slots.length, "l", "lj" + i)}
          </Fragment>
        ))}
        <div className="flex min-w-0 flex-[1.15] flex-col items-stretch justify-center">
          <p className={label} aria-hidden />
          <div className="mb-[0.8em] flex flex-col items-center text-[var(--pd-ball)]">
            <IconTrophy size={56} />
            <p className="lv-num mt-[0.2em] text-[1.5em] font-bold uppercase tracking-[0.2em] text-pd-ink">
              {t("ko.2")}
            </p>
          </div>
          <BracketMatch
            slot={final}
            nameOf={nameOf}
            fresh={!!final.match && fresh.has(final.match.id)}
            big
          />
          {/* Keeps the final's box on the bracket's centre line. */}
          <div className="mt-[0.8em] invisible" aria-hidden>
            <IconTrophy size={56} />
            <p className="text-[1.5em]">&nbsp;</p>
          </div>
        </div>
        {[...right].reverse().map((slots, i) => (
          <Fragment key={"r" + i}>
            {joints(slots.length, "r", "rj" + i)}
            {col(slots, "rc" + i)}
          </Fragment>
        ))}
      </div>
      {others.length > 0 && (
        <div
          className={`mt-[1em] grid gap-[1em] ${others.length === 1 ? "mx-auto w-[45%]" : ""}`}
          style={others.length > 1 ? { gridTemplateColumns: `repeat(${Math.min(others.length, 3)}, minmax(0, 1fr))` } : undefined}
        >
          {others.map(placeMatch)}
        </div>
      )}
    </section>
  );
}

/** A match for a place below the final, under its name. */
function PlaceMatch({ slot: s, nameOf, fresh }: { slot: Slot; nameOf: NameOf; fresh: Set<string> }) {
  const { t } = usePadel();
  return (
    <div className="min-w-0">
      <p className="lv-num mb-[0.35em] truncate text-sm font-bold uppercase tracking-[0.12em] text-[var(--lv-muted)] lg:text-[0.8em]">
        {slotTitle(t, s.ko, s.place)}
      </p>
      <BracketMatch slot={s} nameOf={nameOf} fresh={!!s.match && fresh.has(s.match.id)} />
    </div>
  );
}

function BracketMatch({
  slot,
  nameOf,
  fresh,
  big = false,
}: {
  slot: Slot;
  nameOf: NameOf;
  fresh: boolean;
  big?: boolean;
}) {
  const { t } = usePadel();
  const m = slot.match;

  const row = (
    content: React.ReactNode,
    score: number | null,
    won: boolean,
    lost: boolean,
  ) => (
    <div
      className={`flex items-center gap-[0.5em] px-[0.7em] ${big ? "py-[0.5em]" : "py-[0.38em]"}`}
    >
      <span
        className={`min-w-0 flex-1 truncate ${won ? "font-bold text-pd-ink" : lost ? "text-[var(--lv-muted)]" : "text-pd-ink"}`}
      >
        {content}
      </span>
      {/* A match not drawn has no score to keep room for. */}
      {m && (
        <span
          className={`lv-num w-[1.6em] shrink-0 text-right font-bold ${big ? "text-[1.4em]" : "text-[1.15em]"} ${
            won ? "text-[var(--pd-ball)]" : "text-[var(--lv-muted)]"
          }`}
        >
          {score ?? ""}
        </span>
      )}
    </div>
  );

  let a: React.ReactNode;
  let b: React.ReactNode;
  let sa: number | null = null;
  let sb: number | null = null;
  let aWon = false;
  let bWon = false;
  if (m) {
    const done = isScored(m);
    aWon = done && (m.scoreA as number) > (m.scoreB as number);
    bWon = done && (m.scoreB as number) > (m.scoreA as number);
    a = sideNames(m.a, nameOf);
    b = sideNames(m.b, nameOf);
    sa = m.scoreA;
    sb = m.scoreB;
  } else if (slot.seeds) {
    const seed = (s: Seed) =>
      s.holder ? (
        <>
          <span className="lv-num mr-[0.5em] font-semibold text-pd-ink">
            {seedName(t, s)}
          </span>
          <span className="text-[var(--lv-muted)]">
            {sideNames(s.holder, nameOf)}
          </span>
        </>
      ) : (
        <span className="text-[var(--lv-muted)]">{seedPlace(t, s)}</span>
      );
    a = seed(slot.seeds[0]);
    b = seed(slot.seeds[1]);
  } else {
    // The group places above it say so already; past that, name the match.
    const [x, y] = feederNames(t, slot);
    a = <span className="text-[var(--lv-muted)]">{x}</span>;
    b = <span className="text-[var(--lv-muted)]">{y}</span>;
  }

  return (
    <div
      className={`w-full shrink-0 overflow-hidden rounded-xl border ${big ? "text-[1.1em]" : "text-[0.95em]"} ${
        fresh
          ? "lv-fresh border-[var(--pd-ball)]"
          : m
            ? big
              ? "border-[var(--pd-ball)]/60 bg-pd-ink/5"
              : "border-pd-line-strong bg-pd-ink/5"
            : "border-dashed border-pd-line-strong"
      }`}
    >
      {row(a, sa, aWon, bWon)}
      <div className="h-px bg-[var(--lv-rule)]" />
      {row(b, sb, bWon, aWon)}
    </div>
  );
}

/* ── latest results ────────────────────────────────────────── */

/** The last six scores saved, on a ring that keeps turning slowly. */
function Recent({
  x,
  nameOf,
  fit,
}: {
  x: Tournament;
  nameOf: NameOf;
  fit: boolean;
}) {
  const { t } = usePadel();
  const games = useMemo(() => recent(x, 6), [x]);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setSize({ w: e.contentRect.width, h: e.contentRect.height }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!games.length) return null;

  // Fit the ring to the strip: the front card is the tallest thing in it,
  // and its neighbours either side must not touch it.
  const n = games.length;
  const cardH = Math.max(0, size.h * 0.86);
  // On a phone the front card takes most of the width and its neighbours peek in at the edges.
  const narrow = size.w < 640;
  const cardW = Math.min(
    cardH * 1.9,
    size.w / (narrow ? 1.4 : n >= 3 ? 3.1 : 1.6),
  );
  const h = Math.min(cardH, cardW / 1.3);
  const radius = n >= 3 ? (cardW * 0.58) / Math.sin(Math.PI / n) : cardW * 0.6;
  // A long lens: the front card grows only a little and its neighbours stay readable.
  const perspective = radius * 7;
  // Newest first, so the order reads left to right as the ring turns.
  const key = games.map(({ m }) => m.id).join();

  return (
    <section
      className={
        fit
          ? "relative shrink-0 px-[1.8em] pb-[0.8em]"
          : "relative -mx-4 overflow-hidden"
      }
      aria-label={t("live.recent")}
    >
      <div className={fit ? "-mb-[0.4em]" : "px-4"}>
        <Heading>{t("live.recent")}</Heading>
      </div>
      <div ref={box} className={`lv-ring ${fit ? "h-[13.5em]" : "h-[240px]"}`}>
        {size.w > 0 && (
          <CircularGallery
            key={key}
            items={games}
            getKey={({ m }) => m.id}
            radius={radius}
            itemWidth={cardW}
            itemHeight={h}
            perspective={perspective}
            // Always turning, slowly: about eight seconds a game, a minute a lap.
            autoRotateSpeed={-0.12}
            scrollRotate={false}
            aria-label={t("live.recent")}
            renderItem={(g, i, facing) => (
              <ResultCard
                m={g.m}
                r={g.r}
                nameOf={nameOf}
                latest={i === 0}
                index={i}
                facing={facing}
                width={cardW}
              />
            )}
          />
        )}
      </div>
    </section>
  );
}

function ResultCard({
  m,
  r,
  nameOf,
  latest,
  index,
  facing,
  width,
}: {
  m: Match;
  r: Round;
  nameOf: NameOf;
  latest: boolean;
  /** Place in the list, newest 0: picks the card's shade of blue. */
  index: number;
  /** 1 at the front of the ring, 0 at the back: the glow follows it. */
  facing: number;
  width: number;
}) {
  const { t } = usePadel();
  const a = m.scoreA as number;
  const b = m.scoreB as number;
  const total = a + b || 1;
  const margin = Math.abs(a - b);
  const stage = r.ko
    ? matchTitle(t, r, m)
    : m.group !== undefined
      ? `${groupName(t, m.group)} · ${t("t.round", { n: r.n })}`
      : t("t.round", { n: r.n });
  const row = (ids: readonly string[], score: number, won: boolean) => (
    <div className="flex items-center gap-[0.6em]">
      <span
        className={`line-clamp-2 min-w-0 flex-1 break-words text-[1.05em] leading-tight ${won ? "font-bold" : "lv-rc__muted"}`}
      >
        {sideNames(ids, nameOf)}
      </span>
      <span
        className={`lv-num shrink-0 text-[2.3em] font-bold leading-none ${won ? "lv-rc__score" : "lv-rc__lost"}`}
      >
        {score}
      </span>
    </div>
  );
  const glow = facing ** 4;
  return (
    <article
      // Card text scales with the card, so it reads the same on a phone and a TV.
      style={{
        fontSize: width / 18,
        // The card nearest the front lifts off the page in a glow of its own blue.
        ["--rc-glow" as string]: `0 ${0.8 * glow}em ${1.6 * glow}em -0.3em color-mix(in srgb, var(--rc) ${Math.round(60 * glow)}%, transparent)`,
        ["--rc-delay" as string]: `${index * 1.15}s`,
      }}
      className={`lv-rc lv-rc--${index % 6} flex h-full w-full flex-col justify-between rounded-[1.6em] px-[1.3em] py-[1em]`}
    >
      <span className="lv-rc__sheen" aria-hidden />
      <header className="lv-rc__muted relative flex items-start justify-between gap-[0.6em] text-[0.8em] font-semibold uppercase leading-tight tracking-[0.1em]">
        <span className="min-w-0">
          {t("t.court", { n: m.court })} · {stage}
        </span>
        {latest && (
          <span className="lv-rc__badge lv-num shrink-0 rounded-full px-[0.7em] py-[0.15em] tracking-[0.14em]">
            {t("live.latest")}
          </span>
        )}
      </header>
      <div className="relative flex flex-col gap-[0.25em]">
        {row(m.a, a, a > b)}
        {row(m.b, b, b > a)}
      </div>
      <footer className="relative flex items-center gap-[0.7em]">
        <div
          className="lv-rc__track flex h-[0.4em] flex-1 rounded-full"
          aria-hidden
        >
          <div
            className="lv-rc__bar h-full rounded-full"
            style={{ width: `${(Math.max(a, b) / total) * 100}%` }}
          />
        </div>
        <span className="lv-num shrink-0 text-[0.85em] font-bold">
          {margin ? t("live.margin", { n: margin }) : t("live.draw")}
        </span>
      </footer>
    </article>
  );
}

/* ── highlights ────────────────────────────────────────────── */

/** `level` trims it to fit: 1 drops the stat tiles, 2 keeps two rows a list,
    3 keeps only the wins list. */
function Highlights({
  x,
  lead,
  nameOf,
  level = 0,
}: {
  x: Tournament;
  lead: ReturnType<typeof leaders>;
  nameOf: NameOf;
  level?: number;
}) {
  const { t } = usePadel();
  const pairs = isPairFormat(x.format);
  const empty = !lead.wins.length && !lead.pairs.length;
  const rows = level >= 2 ? 2 : 3;

  return (
    <section className="min-h-0">
      <Heading
        aside={
          lead.points ? t("live.pointsPlayed", { n: lead.points }) : undefined
        }
      >
        {t("live.highlights")}
      </Heading>
      {empty ? (
        <p className="rounded-2xl border border-[var(--lv-rule)] px-[1.1em] py-[1em] text-[var(--lv-muted)]">
          {t("live.noHighlights")}
        </p>
      ) : (
        <div className="flex flex-col gap-[1.1em]">
          <LeaderList
            title={t(pairs ? "live.mostWinsPairs" : "live.mostWins")}
            rows={lead.wins.slice(0, rows)}
            nameOf={nameOf}
            value={(l) => l.won}
            unit={t("live.wins")}
          />
          {level < 3 && (
            <LeaderList
              title={t("live.bestPairs")}
              rows={lead.pairs.slice(0, rows)}
              nameOf={nameOf}
              value={(l) => l.pointsFor}
              unit={t("live.pts")}
            />
          )}

          {level < 1 && (lead.biggestWin || lead.streak) && (
            <div className="grid grid-cols-2 gap-[0.8em] border-t border-[var(--lv-rule)] pt-[1em]">
              {lead.biggestWin && (
                <div className="min-w-0">
                  <p className="text-[0.75em] font-semibold uppercase tracking-[0.14em] text-[var(--lv-muted)]">
                    {t("live.biggestWin")}
                  </p>
                  <p className="lv-num text-[2em] font-bold leading-tight text-[var(--pd-ball)]">
                    +{lead.biggestWin.margin}
                  </p>
                  <p className="line-clamp-2 text-[0.85em] text-pd-ink2 lg:truncate">
                    {(() => {
                      const m = lead.biggestWin.match;
                      const aWon = (m.scoreA as number) > (m.scoreB as number);
                      const w = aWon ? m.a : m.b;
                      const l = aWon ? m.b : m.a;
                      const ws = aWon ? m.scoreA : m.scoreB;
                      const ls = aWon ? m.scoreB : m.scoreA;
                      return (
                        <>
                          <span className="font-semibold text-pd-ink">
                            {sideNames(w, nameOf)}
                          </span>{" "}
                          {ws}–{ls} {sideNames(l, nameOf)}
                        </>
                      );
                    })()}
                  </p>
                </div>
              )}
              {lead.streak && (
                <div className="min-w-0">
                  <p className="text-[0.75em] font-semibold uppercase tracking-[0.14em] text-[var(--lv-muted)]">
                    {t("live.streak")}
                  </p>
                  <p className="lv-num text-[2em] font-bold leading-tight text-pd-ink">
                    {lead.streak.count}
                  </p>
                  <p className="line-clamp-2 text-[0.85em] text-pd-ink2 lg:truncate">
                    <span className="font-semibold text-pd-ink">
                      {sideNames(lead.streak.ids, nameOf)}
                    </span>{" "}
                    · {t("live.streakN", { n: lead.streak.count })}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function LeaderList({
  title,
  rows,
  nameOf,
  value,
  unit,
}: {
  title: string;
  rows: Leader[];
  nameOf: NameOf;
  value: (l: Leader) => number;
  unit: string;
}) {
  if (!rows.length) return null;
  return (
    <div>
      <p className="mb-[0.4em] text-[0.75em] font-semibold uppercase tracking-[0.14em] text-[var(--lv-muted)]">
        {title}
      </p>
      <ol className="flex flex-col gap-[0.3em]">
        {rows.map((l, i) => (
          <li key={l.ids.join()} className="flex items-center gap-[0.6em]">
            <span
              className={`lv-num inline-flex h-[1.6em] w-[1.6em] shrink-0 items-center justify-center rounded-md text-[0.85em] font-bold ${
                i === 0
                  ? "bg-[var(--pd-ball)] text-[var(--pd-navy)]"
                  : "bg-pd-ink/[0.07] text-pd-ink"
              }`}
            >
              {i + 1}
            </span>
            <span
              className={`min-w-0 flex-1 truncate ${i === 0 ? "font-semibold text-pd-ink" : "text-pd-ink2"}`}
            >
              {sideNames(l.ids, nameOf)}
            </span>
            <span className="lv-num shrink-0 text-[1.15em] font-bold text-pd-ink">
              {value(l)}
              <span className="ml-[0.2em] text-[0.7em] font-semibold text-[var(--lv-muted)]">
                {unit}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
