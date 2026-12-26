import { ACCENT, INK, LINE, Logo, MUTED, PAGE, type Assets, type T } from "./imageParts.tsx";
import { BracketDrawing } from "./bracketImage.tsx";
import { A4, BODY, fitText, type Overview } from "../../padel/share/overview.ts";
import { goingThrough, groupLetter } from "../../padel/core/groups.ts";
import { ruleRows } from "../../padel/core/rules.ts";
import { diff, groupTable, isScored } from "../../padel/core/standings.ts";
import { venueName, type Match, type Round, type Tournament } from "../../padel/core/types.ts";
import { arrivalTime, longDate } from "../../padel/core/when.ts";
import { groupName, ordinal, throughText } from "../../padel/ui/stage.ts";
import type { Key, Lang } from "../../padel/ui/i18n.ts";

/* The landscape A4 page: matches, groups and the final stage together. Its
   sizes come from padel/share/overview.ts, which promised they fit. */

const W = A4.width - A4.pad * 2;
const cut = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;

interface Props {
  tournament: Tournament;
  layout: Overview;
  t: T;
  nameOf: (id: string) => string;
}

export function OverviewPage({ assets, lang, ...p }: Props & { assets: Assets; lang: Lang }) {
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
        padding: `0 ${A4.pad}px`,
        background: `linear-gradient(180deg, #e8eefd 0%, ${PAGE} 30%, ${PAGE} 100%)`,
        color: INK,
        fontFamily: "Geist",
      }}
    >
      <Header tournament={x} logo={assets.logo} t={t} lang={lang} />
      <div style={{ height: BODY, display: "flex", gap: A4.gap }}>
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
          <div style={{ height: layout.side.legend, fontSize: 21, fontWeight: 600, color: MUTED, ...cut }}>{throughText(t, x)}</div>
          <BracketDrawing tournament={x} t={t} nameOf={nameOf} shape={layout.bracket} />
        </div>
      </div>
      <div
        style={{
          marginTop: "auto",
          height: A4.footer,
          display: "flex",
          alignItems: "center",
          gap: 12,
          borderTop: `2px solid ${LINE}`,
          fontSize: 24,
          fontWeight: 800,
        }}
      >
        <div style={{ width: 15, height: 15, borderRadius: 8, background: ACCENT }} />
        <div>Bora Padel</div>
      </div>
    </div>
  );
}

function Header({ tournament: x, logo, t, lang }: { tournament: Tournament; logo: string; t: T; lang: Lang }) {
  const title = x.name || t(`format.${x.format}`);
  const venue = venueName(x.venue);
  // How each match is played. Who goes through is said beside the groups.
  const rules = ruleRows(x)
    .filter((r) => ["match", "tie", "third", "deuce", "games"].includes(r.label))
    .map((r) => {
      const value = t(`rule.v.${r.value}` as Key, { n: r.n ?? 0, m: r.m ?? 0, p: r.p ?? 0, place: ordinal(t, r.p ?? 0) });
      return r.label === "match" ? value : `${t(`rule.${r.label}`)}: ${value}`;
    })
    .join(" · ");
  const place = [x.time && t("when.starts", { time: x.time }), venue].filter(Boolean).join(" · ");
  // Once there are scores, nobody needs telling when to arrive.
  const early = x.time && !x.rounds.some((r) => r.matches.some((m) => m.scoreA !== null));
  const right = !!(x.date || place);
  const rightW = 560;
  const leftW = W - 116 - 28 - (right ? rightW + 28 : 0);
  return (
    <div style={{ height: A4.header, display: "flex", alignItems: "center", gap: 28 }}>
      <Logo src={logo} size={116} />
      <div style={{ width: leftW, display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ maxWidth: leftW, fontSize: title.length > 24 ? 42 : 56, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1.2, ...cut }}>{title}</div>
        <div style={{ maxWidth: leftW, fontSize: 25, fontWeight: 600, color: MUTED, ...cut }}>
          {t("share.meta", {
            format: t(`format.${x.format}`),
            players: x.playerIds.length,
            rounds: Math.max(x.plannedRounds, x.rounds.length),
          })}
        </div>
        <div style={{ maxWidth: leftW, fontSize: 25, fontWeight: 600, color: MUTED, ...cut }}>{`${t("rules.title")}: ${rules}`}</div>
      </div>
      {right && (
        <div style={{ width: rightW, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
          {x.date && <div style={{ maxWidth: rightW, fontSize: 33, fontWeight: 800, letterSpacing: -0.5, ...cut }}>{longDate(x.date, lang)}</div>}
          {place && <div style={{ maxWidth: rightW, fontSize: 28, fontWeight: 800, color: ACCENT, ...cut }}>{place}</div>}
          {early && <div style={{ fontSize: 25, fontWeight: 600, color: MUTED }}>{t("when.arriveShort", { time: arrivalTime(x.time as string) })}</div>}
        </div>
      )}
    </div>
  );
}

function RoundOf({ tournament: x, layout, t, nameOf, round, width }: Props & { round: Round; width: number }) {
  const g = layout.games;
  const text = round.byes.length > 0 ? `${t("t.resting")}: ${round.byes.map(nameOf).join(", ")}` : "";
  const room = width - 170;
  // A long list cut short says nothing, and the matches already show who plays.
  const resting = text.length * 15 * 0.555 <= room ? text : "";
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ height: g.heading, display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ fontSize: Math.min(30, g.size + 3), fontWeight: 800, whiteSpace: "nowrap" }}>{t("t.round", { n: round.n })}</div>
        <div style={{ flex: 1, height: 2, background: LINE }} />
        {resting && <div style={{ maxWidth: room, fontSize: fitText(resting, room, 20), fontWeight: 600, color: MUTED, ...cut }}>{resting}</div>}
      </div>
      {round.matches.map((m) => (
        <Row key={m.id} m={m} layout={layout} t={t} nameOf={nameOf} width={width} grouped={(x.groups ?? []).length > 1} />
      ))}
    </div>
  );
}

function Row({ m, layout, t, nameOf, width, grouped }: Omit<Props, "tournament"> & { m: Match; width: number; grouped: boolean }) {
  const g = layout.games;
  // Side by side the columns are narrow, so the court goes in the middle.
  const narrow = layout.columns.length > 1;
  const pad = narrow ? 14 : 18;
  const pill = narrow ? 0 : 112;
  const center = narrow ? 98 : 104;
  const gap = narrow ? 6 : 14;
  const team = Math.floor((width - 4 - pad * 2 - pill - center - gap * (narrow ? 2 : 3)) / 2);
  const scored = isScored(m);
  const group = grouped && m.group !== undefined ? groupName(t, m.group) : "";
  const side = (ids: readonly string[], align: "flex-start" | "flex-end", lost: boolean) => (
    <div style={{ width: team, display: "flex", flexDirection: "column", alignItems: align, color: lost ? MUTED : INK }}>
      {ids.map((id) => (
        <div key={id} style={{ maxWidth: team, height: g.line, display: "flex", alignItems: "center" }}>
          <div style={{ maxWidth: team, fontSize: fitText(nameOf(id), team, g.size), fontWeight: 600, lineHeight: 1.18, ...cut }}>{nameOf(id)}</div>
        </div>
      ))}
    </div>
  );
  const small = { fontSize: narrow ? 15 : 18, fontWeight: 600, color: MUTED, whiteSpace: "nowrap" } as const;
  return (
    <div
      style={{
        height: g.row,
        marginBottom: g.gap,
        display: "flex",
        alignItems: "center",
        gap,
        padding: `0 ${pad}px`,
        borderRadius: 18,
        background: "#ffffff",
        border: `2px solid ${LINE}`,
      }}
    >
      {!narrow && (
        <div
          style={{
            width: pill,
            height: 44,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 13,
            background: INK,
            color: "#ffffff",
            fontSize: 21,
            fontWeight: 800,
            whiteSpace: "nowrap",
          }}
        >
          {t("t.court", { n: m.court })}
        </div>
      )}
      {side(m.a, "flex-start", scored && (m.scoreA as number) < (m.scoreB as number))}
      <div style={{ width: center, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
        {narrow && <div style={{ ...small, color: INK, fontWeight: 800 }}>{t("t.court", { n: m.court }) + (group ? ` · ${groupLetter(m.group ?? 0)}` : "")}</div>}
        <div style={{ fontSize: scored ? g.size + 2 : 20, lineHeight: 1.15, fontWeight: scored ? 800 : 600, color: scored ? ACCENT : MUTED, whiteSpace: "nowrap" }}>
          {scored ? `${m.scoreA}–${m.scoreB}` : "vs"}
        </div>
        {group && !narrow && <div style={small}>{group}</div>}
      </div>
      {side(m.b, "flex-end", scored && (m.scoreB as number) < (m.scoreA as number))}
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
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {rows.map((row, r) => (
        <div key={r} style={{ display: "flex", gap: between, marginBottom: g.gap }}>
          {row.map(({ i, pairs, table }) => {
            const started = table.some((l) => l.played > 0);
            const lines = started ? table.map((l) => ({ ids: l.ids, l })) : pairs.map((ids) => ({ ids: ids as string[], l: null }));
            const names = width - 36 - (started ? stat * 2 + 28 : 0);
            return (
              <div key={i} style={{ width, display: "flex", flexDirection: "column" }}>
                <div style={{ height: g.heading, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 18px 0 0" }}>
                  <div style={{ fontSize: 26, fontWeight: 800 }}>{groupName(t, i)}</div>
                  {started && (
                    <div style={{ display: "flex", fontSize: 18, fontWeight: 600, color: MUTED }}>
                      <div style={{ width: stat, display: "flex", justifyContent: "flex-end" }}>{t("col.won")}</div>
                      <div style={{ width: stat, display: "flex", justifyContent: "flex-end" }}>{t("col.diff")}</div>
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", flexDirection: "column", borderRadius: 18, background: "#ffffff", boxShadow: `0 0 0 2px ${LINE}` }}>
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
                        borderTop: `${k ? 2 : 0}px solid ${LINE}`,
                      }}
                    >
                      {l && <div style={{ width: 28, fontWeight: 800, color: on.has(l.key) ? ACCENT : MUTED }}>{String(k + 1)}</div>}
                      <div style={{ width: names, display: "flex", flexDirection: "column" }}>
                        {(g.cols === 1 ? [ids.map(nameOf).join(" / ")] : ids.map(nameOf)).map((name, n) => (
                          <div key={n} style={{ height: g.line, display: "flex", alignItems: "center" }}>
                            <div style={{ maxWidth: names, fontSize: fitText(name, names, g.size), lineHeight: 1.18, ...cut }}>{name}</div>
                          </div>
                        ))}
                      </div>
                      {l && <div style={{ width: stat, display: "flex", justifyContent: "flex-end", fontWeight: 800, color: ACCENT }}>{String(l.won)}</div>}
                      {l && (
                        <div style={{ width: stat, display: "flex", justifyContent: "flex-end", color: MUTED }}>{`${diff(l) > 0 ? "+" : ""}${diff(l)}`}</div>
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
