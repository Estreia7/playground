import { Logo, type Assets, type T } from "./imageParts.tsx";
import { NIGHT } from "./bracketImage.tsx";
import { fitText } from "../../padel/share/overview.ts";
import { CARD, HEADING, PAGE, PODIUM, cardHeight, type Card, type Finale } from "../../padel/share/finale.ts";
import { average, diff, type Placed } from "../../padel/core/standings.ts";
import { isPairFormat, venueName, type Tournament } from "../../padel/core/types.ts";
import { longDate } from "../../padel/core/when.ts";
import { matchTitle, ordinal } from "../../padel/ui/stage.ts";
import type { Lang } from "../../padel/ui/i18n.ts";

/* Two pictures of a finished tournament, in the look of the landscape page:
   the poster of the winners, and the whole tournament on an upright A4.
   The scene behind them, photo included, comes from podium.ts. */

const { ball: BALL, ink: NAVY, glass: GLASS, soft: SOFT } = NIGHT;
const sport = { fontFamily: "Chakra", fontWeight: 700 } as const;
const cut = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;
/** How wide the scoreboard face's capitals are, against their size. */
const CAPS = 0.66;

export const POSTER = { width: 1080, height: 1350, pad: 56 } as const;

interface Props {
  tournament: Tournament;
  winners: string[];
  scene: string;
  /** Photos by player, for those who have one. */
  faces: Record<string, string>;
  nameOf: (id: string) => string;
  assets: Assets;
  t: T;
  lang: Lang;
}

const titleOf = (x: Tournament, t: T) => (x.name || t(`format.${x.format}`)).toUpperCase();
const details = (x: Tournament, lang: Lang) => [x.date && longDate(x.date, lang), venueName(x.venue)].filter(Boolean).join(", ");
/** One size for all the names, set by the longest. */
const oneSize = (names: string[], width: number, size: number) => Math.min(...names.map((n) => fitText(n, width, size, CAPS)));

/** "Gonçalo Reis Figueiredo" as "Gonçalo F.", for where the whole name can't go. */
function short(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1].slice(0, 1)}.` : name;
}

/** A pair on one line, whole if that can be read, or else both cut short:
    never one name and half of the other. */
function pairLine(names: string[], width: number, size: number, least: number): { text: string; size: number } {
  const whole = names.join(" / ");
  const fit = fitText(whole, width, size, 0.54);
  if (fit >= least || names.length < 2) return { text: whole, size: Math.max(fit, least) };
  const text = names.map(short).join(" / ");
  return { text, size: Math.max(least, fitText(text, width, size, 0.54)) };
}

function Face({ src, name, size, ring }: { src?: string; name: string; size: number; ring?: string }) {
  const border = ring ? { border: `${Math.max(2, Math.round(size * 0.035))}px solid ${ring}` } : {};
  if (src) return <img src={src} width={size} height={size} style={{ borderRadius: size, ...border }} alt="" />;
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#dfe7ff",
        color: "#2347b8",
        fontSize: Math.round(size * 0.44),
        fontWeight: 800,
        ...border,
      }}
    >
      {name.trim().slice(0, 1).toUpperCase()}
    </div>
  );
}

/** The winners' own portraits, where their photo together would be. */
function Portraits({
  winners,
  faces,
  nameOf,
  size,
  left,
  top,
  width,
}: Pick<Props, "winners" | "faces" | "nameOf"> & { size: number; left: number; top: number; width: number }) {
  return (
    <div style={{ position: "absolute", left, top, width, display: "flex", justifyContent: "center", gap: Math.round(size * 0.08) }}>
      {winners.map((id) => (
        <Face key={id} src={faces[id]} name={nameOf(id)} size={size} ring={BALL} />
      ))}
    </div>
  );
}

/* ── the poster ────────────────────────────────────────────── */

export function WinnersPoster({ tournament: x, winners, scene, faces, nameOf, assets, t, lang }: Props) {
  const { width: W, height: H, pad } = POSTER;
  const room = W - pad * 2;
  const title = titleOf(x, t);
  const shout = t(winners.length > 1 ? "win.champions" : "win.first").toUpperCase();
  const names = winners.map((id) => nameOf(id).toUpperCase());
  const size = oneSize(names, room, names.length > 1 ? 92 : 108);
  const facts = details(x, lang);
  return (
    <div style={{ width: W, height: H, display: "flex", position: "relative", color: "#ffffff", fontFamily: "Geist" }}>
      <img src={scene} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      {!x.winnersPhoto && (
        <Portraits winners={winners} faces={faces} nameOf={nameOf} size={winners.length > 1 ? 400 : 500} left={0} top={250} width={W} />
      )}
      <div style={{ position: "absolute", left: pad, top: 48, width: room, display: "flex", alignItems: "center", gap: 22 }}>
        <Logo src={assets.logo} size={92} />
        <div style={{ fontSize: 34, ...sport }}>Bora Padel</div>
      </div>
      <div style={{ position: "absolute", left: pad, bottom: 52, width: room, display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: fitText(shout, room, 190, 0.645), lineHeight: 0.95, letterSpacing: -4, color: BALL, ...sport, whiteSpace: "nowrap" }}>
          {shout}
        </div>
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column" }}>
          {names.map((n) => (
            <div key={n} style={{ fontSize: size, lineHeight: 1.04, letterSpacing: -1, ...sport, whiteSpace: "nowrap" }}>
              {n}
            </div>
          ))}
        </div>
        <div
          style={{
            marginTop: 26,
            width: room,
            display: "flex",
            flexDirection: "column",
            borderTop: "3px solid rgba(255,255,255,0.28)",
            paddingTop: 20,
          }}
        >
          <div style={{ width: room, fontSize: fitText(title, room, 40, CAPS), ...sport, ...cut }}>{title}</div>
          {facts && (
            <div style={{ marginTop: 4, fontSize: fitText(facts, room, 30, 0.56), fontWeight: 600, color: SOFT, whiteSpace: "nowrap" }}>{facts}</div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── the A4 page ───────────────────────────────────────────── */

const W = PAGE.width - PAGE.pad * 2;
const BESIDE = 452;
const slab = { background: "#ffffff", color: NAVY, borderRadius: 18 } as const;

export function FinalePage({ layout, ...p }: Props & { layout: Finale }) {
  const { tournament: x, winners, scene, faces, nameOf, assets, t, lang } = p;
  const title = titleOf(x, t);
  const shout = t(winners.length > 1 ? "win.champions" : "win.first").toUpperCase();
  // The words keep to the left of the photo, where it has faded.
  const room = 560;
  const names = winners.map((id) => nameOf(id).toUpperCase());
  const nameSize = oneSize(names, room, 66);
  const titleW = 740;
  const facts = details(x, lang);
  const tableW = layout.strip ? (W - PAGE.gap) / 2 : W - PAGE.gap - BESIDE;
  return (
    <div
      style={{
        width: PAGE.width,
        height: PAGE.height,
        display: "flex",
        flexDirection: "column",
        position: "relative",
        padding: `0 ${PAGE.pad}px`,
        color: "#ffffff",
        fontFamily: "Geist",
      }}
    >
      <img src={scene} width={PAGE.width} height={PAGE.height} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      {!x.winnersPhoto && (
        <Portraits
          winners={winners}
          faces={faces}
          nameOf={nameOf}
          size={winners.length > 1 ? 290 : 420}
          left={PAGE.width - PAGE.pad - 640}
          top={190}
          width={640}
        />
      )}

      <div style={{ height: layout.hero, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "46px 0 30px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <Logo src={assets.logo} size={104} />
          <div style={{ width: titleW, display: "flex", flexDirection: "column" }}>
            <div style={{ width: titleW, fontSize: fitText(title, titleW, 58, CAPS), lineHeight: 1.1, ...sport, ...cut }}>{title}</div>
            {facts && <div style={{ marginTop: 2, fontSize: fitText(facts, titleW, 27, 0.56), fontWeight: 600, whiteSpace: "nowrap" }}>{facts}</div>}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: fitText(shout, room, 112, 0.645), lineHeight: 1, letterSpacing: -2, color: BALL, ...sport, whiteSpace: "nowrap" }}>
            {shout}
          </div>
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column" }}>
            {names.map((n) => (
              <div key={n} style={{ fontSize: nameSize, lineHeight: 1.08, ...sport, whiteSpace: "nowrap" }}>
                {n}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 10, fontSize: 28, fontWeight: 600, color: SOFT }}>{recordOf(layout.placed[0], layout, p)}</div>
        </div>
      </div>

      {layout.podium.length > 0 && (
        <div style={{ height: PODIUM, marginBottom: PAGE.gap, display: "flex", gap: layout.podium.length > 2 ? 16 : PAGE.gap }}>
          {layout.podium.map((e) => (
            <PodiumCard key={e.line.key} e={e} n={layout.podium.length} layout={layout} {...p} />
          ))}
        </div>
      )}

      <div style={{ height: layout.body, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", gap: PAGE.gap }}>
          {layout.columns.map((rows, i) => (
            <div key={i} style={{ width: tableW, display: "flex", flexDirection: "column" }}>
              <Heading text={i === 0 ? t("t.table") : ""} />
              <Table rows={rows} width={tableW} layout={layout} {...p} />
              {!layout.strip && layout.under.length > 0 && (
                <div style={{ marginTop: PAGE.gap, display: "flex", flexDirection: "column", gap: CARD.gap }}>
                  {layout.under.map((c, k) => (
                    <CardOf key={k} c={c} width={tableW} height={cardHeight(c) + layout.taller.under} {...p} />
                  ))}
                </div>
              )}
            </div>
          ))}
          {!layout.strip && (
            <div style={{ width: BESIDE, display: "flex", flexDirection: "column" }}>
              <Heading text={t(layout.beside[0]?.kind === "match" ? "win.decisive" : "live.highlights")} />
              <div style={{ display: "flex", flexDirection: "column", gap: CARD.gap }}>
                {layout.beside.map((c, k) => (
                  <CardOf key={k} c={c} width={BESIDE} height={cardHeight(c) + layout.taller.beside} {...p} />
                ))}
              </div>
            </div>
          )}
        </div>
        {layout.strip && (
          <div style={{ marginTop: PAGE.gap, display: "flex", gap: 16 }}>
            {layout.under.map((c, k) => (
              <CardOf key={k} c={c} width={(W - 16 * (layout.under.length - 1)) / layout.under.length} height={CARD.match} {...p} />
            ))}
          </div>
        )}
      </div>

      <div style={{ marginTop: "auto", height: PAGE.footer, display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 26 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, ...sport }}>
          <div style={{ width: 16, height: 16, borderRadius: 8, background: BALL }} />
          <div>Bora Padel</div>
        </div>
        <div style={{ fontSize: 23, fontWeight: 600, color: SOFT }}>
          {t("win.meta", { format: t(`format.${x.format}`), players: x.playerIds.length })}
        </div>
      </div>
    </div>
  );
}

const signed = (n: number) => (n > 0 ? "+" : "") + n;

function recordOf({ line }: Placed, layout: Finale, { tournament: x, t }: Pick<Props, "tournament" | "t">): string {
  const wins = t(line.won === 1 ? "win.recordOne" : "win.record", { won: line.won, played: line.played });
  if (isPairFormat(x.format)) return wins;
  return `${wins}, ${pointsOf({ place: 1, line }, layout, t)}`;
}

const pointsOf = ({ line }: Placed, layout: Finale, t: T) =>
  layout.byAverage ? t("win.perGame", { n: average(line).toFixed(1) }) : t("win.points", { n: line.pointsFor });

function Heading({ text }: { text: string }) {
  return <div style={{ height: HEADING, fontSize: 28, lineHeight: 1, ...sport }}>{text}</div>;
}

function PodiumCard({ e, n, layout, ...p }: Props & { e: Placed; n: number; layout: Finale }) {
  const { faces, nameOf, t } = p;
  const gap = n > 2 ? 16 : PAGE.gap;
  const w = (W - gap * (n - 1)) / n;
  const pair = e.line.ids.length > 1;
  const face = n > 2 ? 56 : 84;
  const facesW = pair ? face * 1.72 : face;
  const placeW = n > 2 ? 58 : 92;
  const [side, gapToName] = n > 2 ? [14, 12] : [20, 18];
  const room = w - placeW - facesW - side * 2 - gapToName;
  const whole = e.line.ids.map(nameOf);
  const names = whole.some((x) => fitText(x, room, 26) < 20) ? whole.map(short) : whole;
  const won = t(e.line.won === 1 ? "win.winsOne" : "win.wins", { n: e.line.won });
  const record = pair ? won : `${won}, ${pointsOf(e, layout, t)}`;
  const size = Math.min(...names.map((x) => fitText(x, room, n > 2 ? 26 : 30)));
  return (
    <div style={{ width: w, height: PODIUM, display: "flex", alignItems: "center", padding: `0 ${side}px`, ...slab }}>
      <div style={{ width: placeW, fontSize: n > 2 ? 44 : 64, letterSpacing: -2, color: "#2f5be0", ...sport }}>{ordinal(t, e.place)}</div>
      <div style={{ width: facesW, display: "flex" }}>
        {e.line.ids.map((id, i) => (
          <div key={id} style={{ display: "flex", marginLeft: i ? -Math.round(face * 0.28) : 0 }}>
            <Face src={faces[id]} name={nameOf(id)} size={face} ring="#ffffff" />
          </div>
        ))}
      </div>
      <div style={{ marginLeft: gapToName, width: room, display: "flex", flexDirection: "column" }}>
        {names.map((x) => (
          <div key={x} style={{ width: room, fontSize: size, fontWeight: 800, lineHeight: 1.18, ...cut }}>
            {x}
          </div>
        ))}
        <div style={{ width: room, marginTop: 3, fontSize: n > 2 ? 18 : 21, fontWeight: 600, color: "#56607d", ...cut }}>{record}</div>
      </div>
    </div>
  );
}

function Table({ rows, width, layout, tournament: x, faces, nameOf, t }: Props & { rows: Placed[]; width: number; layout: Finale }) {
  const h = layout.row;
  const pairs = isPairFormat(x.format);
  const size = Math.min(25, Math.round(h * 0.56));
  const face = Math.min(40, h - (h < 34 ? 5 : 10));
  const facesW = pairs ? face * 1.72 : face;
  const placeW = size * 1.9;
  const numW = size * 2.5;
  const room = width - 16 * 2 - placeW - facesW - 12 - numW * 2;
  return (
    <div style={{ width, display: "flex", flexDirection: "column", overflow: "hidden", ...slab }}>
      {rows.map((r, i) => {
        const name = pairLine(r.line.ids.map(nameOf), room, size, Math.round(size * 0.78));
        const first = r.place === 1;
        return (
          <div
            key={r.line.key}
            style={{
              height: h,
              display: "flex",
              alignItems: "center",
              padding: "0 16px",
              fontSize: size,
              fontWeight: 600,
              background: first ? BALL : i % 2 ? "#f1f4fd" : "#ffffff",
            }}
          >
            <div style={{ width: placeW, fontWeight: 800, color: first ? NAVY : "#56607d" }}>{String(r.place)}</div>
            <div style={{ width: facesW, display: "flex" }}>
              {r.line.ids.map((id, k) => (
                <div key={id} style={{ display: "flex", marginLeft: k ? -Math.round(face * 0.28) : 0 }}>
                  <Face src={faces[id]} name={nameOf(id)} size={face} ring={first ? BALL : "#ffffff"} />
                </div>
              ))}
            </div>
            <div
              style={{
                marginLeft: 12,
                width: room,
                fontSize: name.size,
                fontWeight: r.place <= 3 ? 800 : 600,
                ...cut,
              }}
            >
              {name.text}
            </div>
            <div style={{ width: numW, display: "flex", justifyContent: "flex-end", color: first ? NAVY : "#56607d" }}>
              {pairs ? `${r.line.won}${t("live.wins")}` : signed(diff(r.line))}
            </div>
            <div style={{ width: numW, display: "flex", justifyContent: "flex-end", fontWeight: 800 }}>
              {pairs ? signed(diff(r.line)) : layout.byAverage ? average(r.line).toFixed(1) : String(r.line.pointsFor)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CardOf({ c, width, height = cardHeight(c), t, nameOf }: Props & { c: Card; width: number; height?: number }) {
  const inner = width - 40;
  const label = { width: inner, fontSize: 19, fontWeight: 600, color: SOFT, ...cut } as const;
  const names = (ids: readonly string[]) => pairLine(ids.map(nameOf), inner, 26, 19).text;
  const box = {
    width,
    height,
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    padding: "0 20px",
    borderRadius: 18,
    background: GLASS,
  } as const;
  const scoreW = 54;

  if (c.kind === "match" || c.kind === "biggest") {
    const [m, round] = c.kind === "match" ? [c.match, c.round] : [c.win.match, c.win.round];
    const [a, b] = [m.scoreA as number, m.scoreB as number];
    const final = c.kind === "match" && round.ko === 2 && !m.place;
    const compact = height < CARD.match;
    const line = (ids: readonly string[], score: number, won: boolean) => {
      const size = compact ? 22 : 24;
      const n = pairLine(ids.map(nameOf), inner - scoreW - 6, size, 18);
      return (
        <div
          style={{
            width: inner,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            lineHeight: 1.25,
            color: won ? "#ffffff" : SOFT,
          }}
        >
          <div style={{ width: inner - scoreW, fontSize: n.size, fontWeight: won ? 800 : 600, ...cut }}>{n.text}</div>
          <div style={{ width: scoreW, display: "flex", justifyContent: "flex-end", fontSize: size + 4, color: won ? BALL : SOFT, ...sport }}>
            {String(score)}
          </div>
        </div>
      );
    };
    return (
      <div style={{ ...box, ...(final ? { border: `2px solid ${BALL}` } : {}) }}>
        <div style={{ ...label, ...(final ? { color: BALL, fontWeight: 800 } : {}) }}>
          {c.kind === "match" ? matchTitle(t, round, m) : t("live.biggestWin")}
        </div>
        {line(a >= b ? m.a : m.b, Math.max(a, b), a !== b)}
        {line(a >= b ? m.b : m.a, Math.min(a, b), false)}
      </div>
    );
  }

  const [head, main, value] =
    c.kind === "streak"
      ? [t("live.streak"), names(c.ids), t("live.streakN", { n: c.count })]
      : c.kind === "wins"
        ? [t("win.mostWins"), names(c.ids), t(c.won === 1 ? "win.winsOne" : "win.wins", { n: c.won })]
        : c.kind === "pair"
          ? [t("win.bestPair"), names(c.ids), t("win.points", { n: c.points })]
          : [t("win.totals"), t("win.matches", { n: c.matches }), t("live.pointsPlayed", { n: c.points })];
  return (
    <div style={box}>
      <div style={label}>{head}</div>
      <div style={{ width: inner, fontSize: fitText(main, inner, 26, 0.56), fontWeight: 800, lineHeight: 1.25, ...cut }}>{main}</div>
      <div style={{ width: inner, fontSize: 21, fontWeight: 600, color: BALL, ...cut }}>{value}</div>
    </div>
  );
}
