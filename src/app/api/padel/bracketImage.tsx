import { ACCENT, INK, LINE, MUTED, type T } from "./imageParts.tsx";
import { tallBracket } from "../../padel/share/paginate.ts";
import { drawingHeight, fitText, type BracketShape } from "../../padel/share/overview.ts";
import { bracket, placementSlots, type Slot } from "../../padel/core/live.ts";
import { feederNames, seedPlace, slotTitle } from "../../padel/ui/stage.ts";
import type { Tournament } from "../../padel/core/types.ts";

/* The knockout as one drawing: the first matches on the left, joined to the
   ones they lead to, and the final on the right. Matches still to be drawn are
   there from the start, saying who they wait for. Everything sits at a
   worked-out position, so the lines always meet the cards. The sizes come from
   outside: the same drawing fills a tall image or a corner of a landscape page. */

/** On the landscape page it sits on a dark court: white cards once drawn, glass
    before, and the final in the colour of the ball. */
export const NIGHT = { ball: "#d9f24b", ink: "#061241", glass: "rgba(4,13,56,0.62)", soft: "#cdd8ff" } as const;

export function BracketDrawing({
  tournament: x,
  t,
  nameOf,
  shape = tallBracket(bracket(x).length),
  night = false,
}: {
  tournament: Tournament;
  t: T;
  nameOf: (id: string) => string;
  shape?: BracketShape;
  night?: boolean;
}) {
  const rounds = bracket(x);
  const others = placementSlots(x);
  const cols = rounds.length;
  const { width: W, match: H, gap: GAP, heading: HEAD, join } = shape;
  const colW = Math.floor((W - join * (cols - 1)) / cols);
  const left = (c: number) => c * (colW + join);
  /** The middle of a card: halfway between the two that feed it. */
  const middle = (c: number, i: number): number => (c === 0 ? HEAD + i * (H + GAP) + H / 2 : (middle(c - 1, i * 2) + middle(c - 1, i * 2 + 1)) / 2);
  const below = HEAD + rounds[0].length * (H + GAP);
  // A lone match for third goes under the final it runs beside.
  const at = (i: number) => (others.length === 1 ? { c: cols - 1, r: 0 } : { c: i % cols, r: Math.floor(i / cols) });

  const line = (key: string, l: number, top: number, width: number, height: number) => (
    <div key={key} style={{ position: "absolute", left: l, top, width, height, background: night ? "rgba(255,255,255,0.55)" : "#b9c6ee" }} />
  );
  const heading = (key: string, text: string, l: number, top: number, strong: boolean) => (
    <div
      key={key}
      style={{
        position: "absolute",
        left: l,
        top,
        width: colW,
        height: HEAD,
        display: "flex",
        alignItems: "center",
        fontSize: shape.headingSize,
        fontWeight: 800,
        ...(night && { fontFamily: "Chakra", textTransform: "uppercase" as const }),
        color: night ? (strong ? NIGHT.ball : "#ffffff") : strong ? ACCENT : INK,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </div>
  );

  return (
    <div style={{ position: "relative", display: "flex", width: W, height: drawingHeight(x, shape) }}>
      {rounds.map((r, c) => heading("h" + c, slotTitle(t, r[0].ko), left(c), 0, c === cols - 1))}
      {rounds.slice(1).flatMap((r, i) =>
        r.flatMap((_, k) => {
          const c = i + 1;
          const [y1, y2, y] = [middle(c - 1, k * 2), middle(c - 1, k * 2 + 1), middle(c, k)];
          const from = left(c) - join;
          const mid = from + join / 2;
          return [
            line(`a${c}${k}`, from, y1 - 2, join / 2, 4),
            line(`b${c}${k}`, from, y2 - 2, join / 2, 4),
            line(`c${c}${k}`, mid - 2, y1 - 2, 4, y2 - y1 + 4),
            line(`d${c}${k}`, mid, y - 2, join / 2, 4),
          ];
        }),
      )}
      {rounds.flatMap((r, c) =>
        r.map((s) => (
          <Card
            key={`${c}-${s.index}`}
            slot={s}
            t={t}
            nameOf={nameOf}
            left={left(c)}
            top={middle(c, s.index) - H / 2}
            width={colW}
            shape={shape}
            full={shape.label === 0 && cols < 3}
            night={night}
            final={c === cols - 1}
          />
        )),
      )}
      {others.flatMap((s, i) => {
        const { c, r } = at(i);
        const top = below + r * (HEAD + H + GAP);
        return [
          heading("o" + i, slotTitle(t, s.ko, s.place), left(c), top, false),
          <Card key={"p" + i} slot={s} t={t} nameOf={nameOf} left={left(c)} top={top + HEAD} width={colW} shape={shape} full={shape.label === 0 && cols < 3} night={night} final={false} />,
        ];
      })}
    </div>
  );
}

function Card({
  slot,
  t,
  nameOf,
  left,
  top,
  width,
  shape,
  full,
  night,
  final,
}: {
  slot: Slot;
  t: T;
  nameOf: (id: string) => string;
  left: number;
  top: number;
  width: number;
  shape: BracketShape;
  /** Room to say "1st in Group A" instead of "1st A". */
  full: boolean;
  night: boolean;
  final: boolean;
}) {
  const { size, label, match: H } = shape;
  const tight = label === 0;
  const lit = night && final;
  const [strong, weak] = lit ? [NIGHT.ink, "#4a5a12"] : night && !slot.match ? ["#ffffff", NIGHT.soft] : [night ? NIGHT.ink : INK, MUTED];
  const m = slot.match;
  const waits = m ? null : full && slot.seeds ? slot.seeds.map((s) => seedPlace(t, s)) : feederNames(t, slot);
  const court = m && t("t.court", { n: m.court });
  const scored = m && m.scoreA !== null && m.scoreB !== null;
  const room = width - (scored ? (tight ? 80 : 92) : tight ? 32 : 44);
  const side = (i: 0 | 1) => {
    const ids = m ? (i === 0 ? m.a : m.b) : null;
    const [own, other] = m ? (i === 0 ? [m.scoreA, m.scoreB] : [m.scoreB, m.scoreA]) : [null, null];
    const won = own !== null && other !== null && own > other;
    const color = !ids && lit ? strong : !ids || (scored && !won) ? weak : strong;
    return (
      <div style={{ height: tight ? (H - 8) / 2 : 88, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", color, fontSize: ids ? size : size - (tight ? 1 : 4), fontWeight: won ? 800 : 600, lineHeight: 1.18 }}>
          {(ids ? ids.map(nameOf) : [waits![i]]).map((name, k) => (
            <div key={k} style={{ maxWidth: room, ...(tight && { fontSize: fitText(name, room, ids ? size : size - 1) }), overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {name}
            </div>
          ))}
        </div>
        {scored && <div style={{ fontSize: size + (tight ? 6 : 10), fontWeight: 800, ...(night && { fontFamily: "Chakra" }), color: won ? (lit ? strong : ACCENT) : weak }}>{String(own)}</div>}
      </div>
    );
  };
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        width,
        height: H,
        display: "flex",
        flexDirection: "column",
        padding: tight ? "0 14px" : "0 20px",
        borderRadius: night ? 10 : tight ? 18 : 26,
        background: lit ? NIGHT.ball : m ? "#ffffff" : night ? NIGHT.glass : "#f8f9fc",
        border: `${final && !tight ? 4 : 2}px ${m || final ? "solid" : "dashed"} ${lit ? NIGHT.ball : final ? ACCENT : m ? LINE : night ? "rgba(255,255,255,0.38)" : "#c6cbd8"}`,
      }}
    >
      {!tight && (
        <div style={{ height: label, display: "flex", alignItems: "flex-end", fontSize: 23, fontWeight: 600, color: ACCENT }}>{court ?? ""}</div>
      )}
      {side(0)}
      <div style={{ height: 2, background: lit ? "rgba(6,18,65,0.22)" : night && !m ? "rgba(255,255,255,0.18)" : LINE }} />
      {side(1)}
      {/* No strip of its own: it waits on the middle line, where no name reaches. */}
      {tight && court && !scored && (
        <div
          style={{
            position: "absolute",
            right: 10,
            top: H / 2 - 16,
            height: 28,
            display: "flex",
            alignItems: "center",
            padding: "0 10px",
            borderRadius: 9,
            background: night ? NIGHT.ink : INK,
            color: "#ffffff",
            fontSize: 16,
            fontWeight: 800,
          }}
        >
          {court}
        </div>
      )}
    </div>
  );
}
