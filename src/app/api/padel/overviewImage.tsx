import { INK, Logo, MUTED, type Assets, type T } from "./imageParts.tsx";
import { BracketDrawing, NIGHT } from "./bracketImage.tsx";
import { A4, fitText, type Overview } from "../../padel/share/overview.ts";
import { goingThrough, groupLetter } from "../../padel/core/groups.ts";
import { ruleRows } from "../../padel/core/rules.ts";
import { diff, groupTable, isScored } from "../../padel/core/standings.ts";
import { venueName, type Match, type Round, type Tournament } from "../../padel/core/types.ts";
import { arrivalTime, leaf } from "../../padel/core/when.ts";
import { groupName, ordinal, throughText } from "../../padel/ui/stage.ts";
import type { Key, Lang } from "../../padel/ui/i18n.ts";

/* The landscape A4 page: matches, groups and the final stage together, laid on
   a floodlit court (arena.ts). White slabs for what is known, dark glass for
   what is still to be decided, and the colour of the ball for the final.
   Its sizes come from padel/share/overview.ts, which promised they fit. */

const W = A4.width - A4.pad * 2;
const { ball: BALL, ink: NAVY, glass: GLASS, soft: SOFT } = NIGHT;
const cut = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;
const sport = { fontFamily: "Chakra", fontWeight: 700 } as const;
/** How wide the scoreboard face's capitals are, against their size. */
const CAPS = 0.62;
/** One size for a whole list of names, so none looks more important. The odd
    very long one shrinks on its own, without taking the rest with it. */
const together = (names: string[], width: number, size: number, letter?: number) => {
  const sizes = names.map((n) => fitText(n, width, size, letter)).sort((a, b) => a - b);
  return Math.max(Math.round(size * 0.8), sizes[Math.floor(sizes.length * 0.13)] ?? size);
};

interface Props {
  tournament: Tournament;
  layout: Overview;
  t: T;
  nameOf: (id: string) => string;
  /** Photos by player, for those who have one. */
  faces: Record<string, string>;
}

export function OverviewPage({ assets, arena, lang, ...p }: Props & { assets: Assets; arena: string; lang: Lang }) {
  const { tournament: x, layout, t, nameOf } = p;
  const colGap = 24;
  const colW = Math.floor((layout.games.width - colGap * (layout.columns.length - 1)) / layout.columns.length);
  return (
    <div
      style={{
        width: A4.width,
        height: A4.height,
        display: "flex",
        flexDirection: "column",
        position: "relative",
        padding: `0 ${A4.pad}px`,
        color: "#ffffff",
        fontFamily: "Geist",
      }}
    >
      <img src={arena} width={A4.width} height={A4.height} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <Header tournament={x} height={layout.header} logo={assets.logo} t={t} lang={lang} />
      <div style={{ height: layout.body, display: "flex", gap: A4.gap }}>
        <div style={{ width: layout.games.width, display: "flex", gap: colGap }}>
          {layout.columns.map((rounds, i) => (
            <div key={i} style={{ width: colW, display: "flex", flexDirection: "column", gap: layout.games.roundGap }}>
              {rounds.map((r) => (
                <RoundOf key={r.n} {...p} round={r} width={colW} />
              ))}
            </div>
          ))}
        </div>
        <div style={{ width: layout.side.width, display: "flex", flexDirection: "column" }}>
          <Groups {...p} />
          <div style={{ height: layout.side.legend, fontSize: 21, fontWeight: 600, color: SOFT, ...cut }}>{throughText(t, x)}</div>
          <BracketDrawing tournament={x} t={t} nameOf={nameOf} shape={layout.bracket} night />
        </div>
      </div>
      <div style={{ marginTop: "auto", height: A4.footer, display: "flex", alignItems: "center", gap: 12, fontSize: 24, ...sport }}>
        <div style={{ width: 16, height: 16, borderRadius: 8, background: BALL }} />
        <div>Bora Padel</div>
      </div>
    </div>
  );
}

/** The name on the left, the rackets of the photo in the middle, the day on the right. */
function Header({ tournament: x, height, logo, t, lang }: { tournament: Tournament; height: number; logo: string; t: T; lang: Lang }) {
  const big = height > 240;
  const title = (x.name || t(`format.${x.format}`)).toUpperCase();
  const venue = venueName(x.venue);
  // How each match is played. Who goes through is said beside the groups.
  const rules = ruleRows(x)
    .filter((r) => ["match", "tie", "third", "deuce", "games"].includes(r.label))
    .map((r) => {
      const value = t(`rule.v.${r.value}` as Key, { n: r.n ?? 0, m: r.m ?? 0, p: r.p ?? 0, place: ordinal(t, r.p ?? 0) });
      return r.label === "match" ? value : `${t(`rule.${r.label}`)}: ${value.charAt(0).toLowerCase() + value.slice(1)}`;
    })
    .join(", ");
  const day = x.date ? leaf(x.date, lang) : null;
  // Once there are scores, nobody needs telling when to arrive.
  const early = x.time && !x.rounds.some((r) => r.matches.some((m) => m.scoreA !== null));
  const place = [x.time, venue].filter(Boolean).join("  ");
  const logoSize = big ? 118 : 100;
  const leftW = (big ? 1010 : 1120) - A4.pad - logoSize - 26;
  // A long name goes on two lines rather than small on one.
  const oneLine = fitText(title, leftW, big ? 104 : 74, CAPS);
  const two = oneLine < (big ? 56 : 42);
  const titleSize = two ? fitText(title.slice(0, Math.ceil(title.length * 0.6)), leftW, big ? 60 : 44, CAPS) : oneLine;
  const line = { maxWidth: leftW, fontWeight: 600, color: SOFT, ...cut } as const;
  return (
    <div style={{ height, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
        <Logo src={logo} size={logoSize} />
        <div style={{ width: leftW, display: "flex", flexDirection: "column" }}>
          <div style={{ maxWidth: leftW, fontSize: titleSize, lineHeight: 1.05, letterSpacing: -1, ...sport, ...(two ? { display: "block", lineClamp: 2 } : cut) }}>{title}</div>
          <div style={{ ...line, marginTop: big ? 10 : 4, fontSize: big ? 28 : 25, color: "#ffffff" }}>
            {t("share.meta", {
              format: t(`format.${x.format}`),
              players: x.playerIds.length,
              rounds: Math.max(x.plannedRounds, x.rounds.length),
            })}
          </div>
          <div style={{ ...line, marginTop: 4, fontSize: fitText(rules, leftW, big ? 26 : 23, 0.52) }}>{rules}</div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
        {day && (
          <div style={{ display: "flex", alignItems: "center", gap: 14, color: BALL }}>
            <div style={{ fontSize: big ? 128 : 84, lineHeight: 0.95, letterSpacing: -3, ...sport }}>{day.day}</div>
            <div style={{ display: "flex", flexDirection: "column", fontSize: big ? 44 : 31, lineHeight: 1.08, ...sport }}>
              <div>{day.month.toUpperCase()}</div>
              <div style={{ color: "#ffffff" }}>{day.weekday.toUpperCase().slice(0, 3)}</div>
            </div>
          </div>
        )}
        {place && (
          <div style={{ maxWidth: 300, marginTop: big ? 8 : 2, fontSize: fitText(place, 300, big ? 34 : 27, 0.56), whiteSpace: "pre", ...sport }}>{place}</div>
        )}
        {early && <div style={{ marginTop: 2, fontSize: big ? 22 : 20, fontWeight: 600 }}>{t("when.arriveShort", { time: arrivalTime(x.time as string) })}</div>}
      </div>
    </div>
  );
}

function RoundOf({ round, width, ...p }: Props & { round: Round; width: number }) {
  const { tournament: x, layout, t, nameOf } = p;
  const g = layout.games;
  const text = round.byes.length > 0 ? `${t("t.resting")}: ${round.byes.map(nameOf).join(", ")}` : "";
  const room = width - 190;
  // A long list cut short says nothing, and the matches already show who plays.
  const resting = text.length * 15 * 0.555 <= room ? text : "";
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ height: g.heading, display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ fontSize: Math.min(32, g.size + 8), whiteSpace: "nowrap", ...sport }}>{t("t.round", { n: round.n }).toUpperCase()}</div>
        <div style={{ flex: 1, height: 3, background: "linear-gradient(90deg, rgba(255,255,255,0.75), rgba(255,255,255,0.08))" }} />
        {resting && <div style={{ maxWidth: room, fontSize: fitText(resting, room, 20), fontWeight: 600, color: SOFT, ...cut }}>{resting}</div>}
      </div>
      {round.matches.map((m) => (
        <Row key={m.id} {...p} m={m} width={width} grouped={(x.groups ?? []).length > 1} />
      ))}
    </div>
  );
}

function Row({ tournament: x, m, layout, t, nameOf, faces, width, grouped }: Props & { m: Match; width: number; grouped: boolean }) {
  const g = layout.games;
  // Side by side the columns are narrow, so the court goes in the middle.
  const narrow = layout.columns.length > 1;
  const tab = narrow ? 0 : 126;
  const pad = narrow ? 14 : 20;
  const center = narrow ? 100 : 104;
  const team = Math.floor((width - tab - pad * 2 - center - 12) / 2);
  const scored = isScored(m);
  const group = grouped && m.group !== undefined ? groupName(t, m.group) : "";
  const photo = !narrow && g.row >= 76 && Object.keys(faces).length * 2 >= x.playerIds.length ? Math.min(58, g.row - 22) : 0;
  const room = team - (photo ? photo * 1.62 + 14 : 0);
  const size = together(x.playerIds.map(nameOf), room, g.size, CAPS);

  const side = (ids: readonly string[], right: boolean, lost: boolean) => (
    <div style={{ width: team, display: "flex", flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: 14 }}>
      {photo > 0 && (
        <div style={{ display: "flex", width: photo * 1.62, flexShrink: 0 }}>
          {ids.map((id, i) => (
            <Face key={id} src={faces[id]} name={nameOf(id)} size={photo} shift={i ? -photo * 0.38 : 0} />
          ))}
        </div>
      )}
      <div style={{ width: room, display: "flex", flexDirection: "column", alignItems: right ? "flex-end" : "flex-start", color: lost ? MUTED : INK }}>
        {ids.map((id) => {
          const name = nameOf(id).toUpperCase();
          return (
            <div key={id} style={{ height: g.line, display: "flex", alignItems: "center" }}>
              <div style={{ maxWidth: room, fontSize: fitText(name, room, size, CAPS), lineHeight: 1.15, ...sport, ...cut }}>{name}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
  const vs = Math.min(54, g.row - (narrow ? 34 : 16) - (group && !narrow ? 14 : 0));
  return (
    <div
      style={{
        height: g.row,
        marginBottom: g.gap,
        display: "flex",
        alignItems: "center",
        position: "relative",
        paddingRight: pad,
        borderRadius: 8,
        overflow: "hidden",
        background: "linear-gradient(90deg, #ffffff 0%, #ffffff 62%, #e4ebff 100%)",
      }}
    >
      {!narrow && (
        <div style={{ width: tab, height: g.row, flexShrink: 0, display: "flex", position: "relative" }}>
          <svg width={tab} height={g.row} viewBox={`0 0 ${tab} ${g.row}`} style={{ position: "absolute", left: 0, top: 0 }}>
            <path d={`M0 0H${tab}L${tab - 22} ${g.row}H0Z`} fill={BALL} />
            <path d={`M0 0H${tab - 9}L${tab - 31} ${g.row}H0Z`} fill={NAVY} />
          </svg>
          <div style={{ width: tab - 20, height: g.row, display: "flex", alignItems: "center", justifyContent: "center", color: "#ffffff", fontSize: 20, whiteSpace: "nowrap", ...sport }}>
            {t("t.court", { n: m.court }).toUpperCase()}
          </div>
        </div>
      )}
      <div style={{ width: pad, flexShrink: 0 }} />
      {side(m.a, false, scored && (m.scoreA as number) < (m.scoreB as number))}
      <div style={{ width: center + 12, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        {narrow && (
          <div style={{ fontSize: 15, fontWeight: 800, color: INK, whiteSpace: "nowrap" }}>
            {t("t.court", { n: m.court }) + (group ? `, ${groupLetter(m.group ?? 0)}` : "")}
          </div>
        )}
        {scored ? (
          <div
            style={{ display: "flex", alignItems: "center", justifyContent: "center", height: vs, padding: "0 12px", borderRadius: 6, background: NAVY, color: "#ffffff", fontSize: Math.min(34, vs * 0.72), whiteSpace: "nowrap", ...sport }}
          >
            {`${m.scoreA}–${m.scoreB}`}
          </div>
        ) : (
          <div
            style={{ width: vs, height: vs, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: vs, background: "radial-gradient(circle at 35% 30%, #f1ff8f, #d9f24b 55%, #b4cf23)", color: NAVY, fontSize: vs * 0.46, ...sport }}
          >
            VS
          </div>
        )}
        {group && !narrow && <div style={{ fontSize: 16, fontWeight: 600, color: MUTED, whiteSpace: "nowrap" }}>{group}</div>}
      </div>
      {side(m.b, true, scored && (m.scoreB as number) < (m.scoreA as number))}
    </div>
  );
}

function Face({ src, name, size, shift }: { src?: string; name: string; size: number; shift: number }) {
  const ring = { width: size, height: size, borderRadius: size, border: "3px solid #ffffff", marginLeft: shift, flexShrink: 0 } as const;
  return src ? (
    <img src={src} width={size} height={size} style={ring} alt="" />
  ) : (
    <div style={{ ...ring, display: "flex", alignItems: "center", justifyContent: "center", background: "#dbe5ff", color: "#1f43b8", fontSize: size * 0.42, ...sport }}>
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

/** Who is in each group; the table itself once it has a result. */
function Groups({ tournament: x, layout, t, nameOf }: Props) {
  const g = layout.groups;
  const between = 16;
  const width = g.cols === 1 ? layout.side.width : (layout.side.width - between) / 2;
  const on = goingThrough(x);
  const all = (x.groups ?? []).map((pairs, i) => ({ i, pairs, table: groupTable(x, i) }));
  const rows = Array.from({ length: Math.ceil(all.length / g.cols) }, (_, r) => all.slice(r * g.cols, (r + 1) * g.cols));
  const stat = 48;
  const labels = (ids: readonly string[]) => (g.cols === 1 ? [ids.map(nameOf).join(" / ")] : ids.map(nameOf));
  const started = all.some(({ table }) => table.some((l) => l.played > 0));
  const names = width - 36 - (started ? stat * 2 + 28 : 0);
  const size = together(all.flatMap(({ pairs }) => pairs.flatMap((p) => labels(p))), names, g.size);
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {rows.map((row, r) => (
        <div key={r} style={{ display: "flex", gap: between, marginBottom: g.gap }}>
          {row.map(({ i, pairs, table }) => {
            const lines = started ? table.map((l) => ({ ids: l.ids, l })) : pairs.map((ids) => ({ ids: ids as string[], l: null }));
            return (
              <div key={i} style={{ width, display: "flex", flexDirection: "column" }}>
                <div style={{ height: g.heading, display: "flex", alignItems: "center", justifyContent: "space-between", paddingRight: 18 }}>
                  <div style={{ fontSize: 30, ...sport }}>{groupName(t, i).toUpperCase()}</div>
                  {started && (
                    <div style={{ display: "flex", fontSize: 18, fontWeight: 600, color: SOFT }}>
                      <div style={{ width: stat, display: "flex", justifyContent: "flex-end" }}>{t("col.won")}</div>
                      <div style={{ width: stat, display: "flex", justifyContent: "flex-end" }}>{t("col.diff")}</div>
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", flexDirection: "column", borderRadius: 10, background: GLASS }}>
                  {lines.map(({ ids, l }, k) => (
                    <div
                      key={ids.join()}
                      style={{
                        height: g.row,
                        display: "flex",
                        alignItems: "center",
                        padding: "0 18px",
                        fontSize: g.size,
                        fontWeight: 600,
                        borderTop: `${k ? 2 : 0}px solid rgba(255,255,255,0.14)`,
                      }}
                    >
                      {l && <div style={{ width: 28, color: on.has(l.key) ? BALL : SOFT, ...sport }}>{String(k + 1)}</div>}
                      <div style={{ width: names, display: "flex", flexDirection: "column" }}>
                        {labels(ids).map((name, n) => (
                          <div key={n} style={{ height: g.line, display: "flex", alignItems: "center" }}>
                            <div style={{ maxWidth: names, fontSize: fitText(name, names, size), lineHeight: 1.18, ...cut }}>{name}</div>
                          </div>
                        ))}
                      </div>
                      {l && <div style={{ width: stat, display: "flex", justifyContent: "flex-end", color: BALL, ...sport }}>{String(l.won)}</div>}
                      {l && (
                        <div style={{ width: stat, display: "flex", justifyContent: "flex-end", color: SOFT }}>{`${diff(l) > 0 ? "+" : ""}${diff(l)}`}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
