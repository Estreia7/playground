import { ACCENT, INK, LINE, MUTED, type T } from "./imageParts.tsx";
import { BRACKET, IMAGE_WIDTH, PAD, bracketHeight } from "../../padel/share/paginate.ts";
import { bracket, placementSlots, type Slot } from "../../padel/core/live.ts";
import { feederNames, slotTitle } from "../../padel/ui/stage.ts";
import type { Tournament } from "../../padel/core/types.ts";

/* The knockout as one drawing: the first matches on the left, joined to the
   ones they lead to, and the final on the right. Matches still to be drawn are
   there from the start, saying who they wait for. Everything sits at a
   worked-out position, so the lines always meet the cards. */

const W = IMAGE_WIDTH - PAD * 2;
const { match: H, gap: GAP, heading: HEAD } = BRACKET;

export function BracketDrawing({ tournament: x, t, nameOf }: { tournament: Tournament; t: T; nameOf: (id: string) => string }) {
  const rounds = bracket(x);
  const others = placementSlots(x);
  const cols = rounds.length;
  const join = cols === 2 ? 88 : 48;
  const colW = Math.floor((W - join * (cols - 1)) / cols);
  const left = (c: number) => c * (colW + join);
  /** The middle of a card: halfway between the two that feed it. */
  const middle = (c: number, i: number): number => (c === 0 ? HEAD + i * (H + GAP) + H / 2 : (middle(c - 1, i * 2) + middle(c - 1, i * 2 + 1)) / 2);
  const below = HEAD + rounds[0].length * (H + GAP);
  // A lone match for third goes under the final it runs beside.
  const at = (i: number) => (others.length === 1 ? { c: cols - 1, r: 0 } : { c: i % cols, r: Math.floor(i / cols) });
  const size = cols === 2 ? 34 : 27;

  const line = (key: string, l: number, top: number, width: number, height: number) => (
    <div key={key} style={{ position: "absolute", left: l, top, width, height, background: "#b9c6ee" }} />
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
        fontSize: cols === 2 ? 36 : 29,
        fontWeight: 800,
        color: strong ? ACCENT : INK,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </div>
  );

  return (
    <div style={{ position: "relative", display: "flex", width: W, height: bracketHeight(x) }}>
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
            size={size}
            final={c === cols - 1}
          />
        )),
      )}
      {others.flatMap((s, i) => {
        const { c, r } = at(i);
        const top = below + r * (HEAD + H + GAP);
        return [
          heading("o" + i, slotTitle(t, s.ko, s.place), left(c), top, false),
          <Card key={"p" + i} slot={s} t={t} nameOf={nameOf} left={left(c)} top={top + HEAD} width={colW} size={size} final={false} />,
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
  size,
  final,
}: {
  slot: Slot;
  t: T;
  nameOf: (id: string) => string;
  left: number;
  top: number;
  width: number;
  size: number;
  final: boolean;
}) {
  const m = slot.match;
  const waits = m ? null : feederNames(t, slot);
  const scored = m && m.scoreA !== null && m.scoreB !== null;
  const side = (i: 0 | 1) => {
    const ids = m ? (i === 0 ? m.a : m.b) : null;
    const [own, other] = m ? (i === 0 ? [m.scoreA, m.scoreB] : [m.scoreB, m.scoreA]) : [null, null];
    const won = own !== null && other !== null && own > other;
    const color = !ids || (scored && !won) ? MUTED : INK;
    return (
      <div style={{ height: 88, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", color, fontSize: ids ? size : size - 4, fontWeight: won ? 800 : 600, lineHeight: 1.18 }}>
          {(ids ? ids.map(nameOf) : [waits![i]]).map((name, k) => (
            <div key={k} style={{ maxWidth: width - (scored ? 92 : 44), overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {name}
            </div>
          ))}
        </div>
        {scored && <div style={{ fontSize: size + 10, fontWeight: 800, color: won ? ACCENT : MUTED }}>{String(own)}</div>}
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
        padding: "0 20px",
        borderRadius: 26,
        background: m ? "#ffffff" : "#f8f9fc",
        border: `${final ? 4 : 2}px ${m || final ? "solid" : "dashed"} ${final ? ACCENT : m ? LINE : "#c6cbd8"}`,
      }}
    >
      <div style={{ height: 38, display: "flex", alignItems: "flex-end", fontSize: 23, fontWeight: 600, color: ACCENT }}>
        {m ? t("t.court", { n: m.court }) : ""}
      </div>
      {side(0)}
      <div style={{ height: 2, background: LINE }} />
      {side(1)}
    </div>
  );
}
