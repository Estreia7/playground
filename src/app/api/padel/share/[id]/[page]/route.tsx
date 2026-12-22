import { ImageResponse } from "next/og";
import { promises as fs } from "fs";
import path from "path";
import { readClub } from "../../../store.ts";
import { requireOrganiser, unauthorized } from "../../../auth.ts";
import { IMAGE_WIDTH, PAD, SIZE, hasDetails, paginate, type RoundBlock, type SharePage } from "../../../../../padel/share/paginate.ts";
import { translate, type Key, type Lang } from "../../../../../padel/ui/i18n.ts";
import { venueName, type Club, type Match, type Tournament } from "../../../../../padel/core/types.ts";
import { arrivalTime, leaf, longDate, shortDate } from "../../../../../padel/core/when.ts";
import { groupName, roundTitle } from "../../../../../padel/ui/stage.ts";

export const dynamic = "force-dynamic";

/* One image of a tournament's matches.

   GET /api/padel/share/<tournament>/<n>.png?lang=pt

   This is a real URL for each image, which is the point: it can be copied to the
   clipboard as a picture, shared as a file, saved, or pasted as a link, and it
   always shows the tournament as it is now, scores included once they exist.

   Layout comes from padel/share/paginate.ts, so the heights drawn here are the
   heights the pagination promised. The image is built of single-line rows: a
   name too long for its space is cut with an ellipsis rather than wrapped,
   because a wrapped line would push the rows below it out of the image. */

// The light padel palette (padel/padel.css): white cards on a cool grey page,
// near-black ink, one blue for what matters. The logo tile keeps its own tint.
const PAGE = "#f3f4f8";
const INK = "#16181d";
const ACCENT = "#3563e9";
const MUTED = "#676d7c";
const LINE = "#e6e8ee";
const TILE = "#f3f8e2";

/* The card, from the outside in. These add up to the page width, which is what
   fixes how much room a name has. */
const CARD_W = IMAGE_WIDTH - PAD * 2; // 968
const CARD_PAD = 22;
const GAP = 18;
const PILL = 138;
const CENTER = 110;
const TEAM_W = (CARD_W - 4 - CARD_PAD * 2 - PILL - CENTER - GAP * 3) / 2; // 309, the 4 being the border

interface Assets {
  semiBold: ArrayBuffer;
  extraBold: ArrayBuffer;
  logo: string;
}

let assets: Promise<Assets> | null = null;

/** Fonts and the logo, read once. Reading a 130 KB font on every request would
    be most of the time this route spends. */
function loadAssets(): Promise<Assets> {
  if (!assets) {
    assets = (async () => {
      const dir = path.join(process.cwd(), "src", "app", "padel", "share", "fonts");
      const toBuffer = (b: Buffer): ArrayBuffer =>
        b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
      const [semi, extra, logo] = await Promise.all([
        fs.readFile(path.join(dir, "Geist-SemiBold.ttf")),
        fs.readFile(path.join(dir, "Geist-ExtraBold.ttf")),
        fs.readFile(path.join(process.cwd(), "public", "padel-logo-128.png")),
      ]);
      return {
        semiBold: toBuffer(semi),
        extraBold: toBuffer(extra),
        logo: "data:image/png;base64," + logo.toString("base64"),
      };
    })().catch((error) => {
      // A failed read must not be remembered, or one bad moment would break
      // every image until the server restarts.
      assets = null;
      throw error;
    });
  }
  return assets;
}

type Ctx = { params: Promise<{ id: string; page: string }> };

export async function GET(request: Request, ctx: Ctx) {
  if (!(await requireOrganiser(request))) return unauthorized();
  const { id, page } = await ctx.params;
  const url = new URL(request.url);
  const lang: Lang = url.searchParams.get("lang") === "en" ? "en" : "pt";

  // "2.png" and "2" both mean the second image.
  const number = Number(page.replace(/\.png$/i, ""));
  if (!Number.isInteger(number) || number < 1) {
    return Response.json({ error: "badRequest" }, { status: 400 });
  }

  const club = await readClub();
  const tournament = club.tournaments.find((t) => t.id === id);
  if (!tournament) return Response.json({ error: "notFound" }, { status: 404 });

  const pages = paginate(tournament);
  const current = pages[number - 1];
  if (!current) return Response.json({ error: "notFound" }, { status: 404 });

  const a = await loadAssets();
  const t = (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const nameOf = (pid: string) => club.players.find((p) => p.id === pid)?.name ?? "?";

  return new ImageResponse(<Sheet club={club} tournament={tournament} page={current} assets={a} t={t} lang={lang} nameOf={nameOf} />, {
    width: IMAGE_WIDTH,
    height: current.height,
    fonts: [
      { name: "Geist", data: a.semiBold, weight: 600, style: "normal" },
      { name: "Geist", data: a.extraBold, weight: 800, style: "normal" },
    ],
    headers: {
      // The tournament changes as scores come in, and the URL is stable, so
      // nothing may be cached under it. The app adds a revision to the address
      // it asks for.
      "Cache-Control": "no-store",
      "Content-Disposition": `inline; filename="padel-jogos-${number}.png"`,
    },
  });
}

/* ── the image ─────────────────────────────────────────────── */

type T = (key: Key, vars?: Record<string, string | number>) => string;

interface SheetProps {
  club: Club;
  tournament: Tournament;
  page: SharePage;
  assets: Assets;
  t: T;
  lang: Lang;
  nameOf: (id: string) => string;
}

function Sheet({ tournament, page, assets, t, lang, nameOf }: SheetProps) {
  const title = tournament.name || t(`format.${tournament.format}` as Key);
  const meta = t("share.meta", {
    format: t(`format.${tournament.format}` as Key),
    players: tournament.playerIds.length,
    rounds: Math.max(tournament.plannedRounds, tournament.rounds.length),
  });

  const facts = [tournament.date && shortDate(tournament.date, lang), tournament.time, venueName(tournament.venue)].filter(Boolean).join(", ");

  return (
    <div
      style={{
        width: IMAGE_WIDTH,
        height: page.height,
        display: "flex",
        flexDirection: "column",
        padding: `0 ${PAD}px`,
        background: `linear-gradient(180deg, #e8eefd 0%, ${PAGE} 30%, ${PAGE} 100%)`,
        color: INK,
        fontFamily: "Geist",
      }}
    >
      {page.first ? (
        <Header logo={assets.logo} title={title} meta={meta} />
      ) : (
        <SlimHeader logo={assets.logo} title={title} facts={facts} label={roundsLabel(page, t)} />
      )}

      {page.first && hasDetails(tournament) && <Details tournament={tournament} t={t} lang={lang} />}

      {page.blocks.map((block) => (
        <Round key={block.roundN + (block.continued ? "c" : "")} block={block} t={t} nameOf={nameOf} />
      ))}

      <Footer number={page.number} total={page.total} />
    </div>
  );
}

function roundsLabel(page: SharePage, t: T): string {
  const first = page.blocks[0];
  const last = page.blocks[page.blocks.length - 1];
  // A knockout round goes by its name: "Round 9 – Final", "Semi-finals".
  if (first && last && (first.ko || last.ko)) {
    const a = roundTitle(t, { n: first.roundN, ko: first.ko });
    const b = roundTitle(t, { n: last.roundN, ko: last.ko });
    return a === b ? a : a + " – " + b;
  }
  return page.fromRound === page.toRound
    ? t("share.round", { n: page.fromRound })
    : t("share.rounds", { from: page.fromRound, to: page.toRound });
}

function Logo({ src, size }: { src: string; size: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.26),
        background: TILE,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <img src={src} width={Math.round(size * 0.86)} height={Math.round(size * 0.86)} alt="" />
    </div>
  );
}

function Header({ logo, title, meta }: { logo: string; title: string; meta: string }) {
  return (
    <div style={{ height: SIZE.header, display: "flex", alignItems: "center", gap: 32 }}>
      <Logo src={logo} size={132} />
      <div style={{ display: "flex", flexDirection: "column", gap: 12, width: 760 }}>
        <div
          style={{
            // A long name gets smaller letters before it gets cut.
            fontSize: title.length > 20 ? 46 : 64,
            fontWeight: 800,
            lineHeight: 1.05,
            letterSpacing: -1.5,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {title}
        </div>
        <div style={{ fontSize: 32, fontWeight: 600, color: MUTED, whiteSpace: "nowrap" }}>{meta}</div>
      </div>
    </div>
  );
}

const Clock = "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z";
const Pin = "M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z";

function Fact({ icon, text }: { icon: string; text: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 30, fontWeight: 600, whiteSpace: "nowrap" }}>
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={icon} />
      </svg>
      <div>{text}</div>
    </div>
  );
}

/** When and where, with the same calendar leaf the players see in the app. */
function Details({ tournament, t, lang }: { tournament: Tournament; t: T; lang: Lang }) {
  const { date, time } = tournament;
  const venue = venueName(tournament.venue);
  const day = date ? leaf(date, lang) : null;
  // Once there are scores, nobody needs telling when to arrive.
  const early = time && !tournament.rounds.some((r) => r.matches.some((m) => m.scoreA !== null));
  return (
    <div style={{ height: SIZE.details, display: "flex", alignItems: "flex-start" }}>
      <div
        style={{
          width: CARD_W,
          height: SIZE.details - 32,
          display: "flex",
          alignItems: "center",
          gap: 26,
          padding: "0 22px",
          borderRadius: 32,
          background: "#ffffff",
          border: `2px solid ${LINE}`,
        }}
      >
        {day && (
          <div
            style={{
              width: 140,
              height: 140,
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              borderRadius: 24,
              border: `2px solid ${LINE}`,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: 140,
                height: 40,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: ACCENT,
                color: "#ffffff",
                fontSize: 26,
                fontWeight: 800,
              }}
            >
              {day.weekday}
            </div>
            <div style={{ fontSize: 58, fontWeight: 800, lineHeight: 1, marginTop: 6 }}>{day.day}</div>
            <div style={{ fontSize: 25, fontWeight: 600, lineHeight: 1, marginTop: 2, color: MUTED }}>{day.month}</div>
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {date && <div style={{ fontSize: 38, fontWeight: 800, letterSpacing: -0.5, whiteSpace: "nowrap" }}>{longDate(date, lang)}</div>}
          <div style={{ display: "flex", gap: 28 }}>
            {time && <Fact icon={Clock} text={t("when.starts", { time })} />}
            {venue && <Fact icon={Pin} text={venue} />}
          </div>
          {early && <div style={{ fontSize: 28, fontWeight: 600, color: MUTED }}>{t("when.arriveShort", { time: arrivalTime(time) })}</div>}
        </div>
      </div>
    </div>
  );
}

function SlimHeader({ logo, title, facts, label }: { logo: string; title: string; facts: string; label: string }) {
  return (
    <div style={{ height: SIZE.slimHeader, display: "flex", alignItems: "center", gap: 22 }}>
      <Logo src={logo} size={76} />
      <div style={{ display: "flex", flexDirection: "column", width: 600 }}>
        <div
          style={{
            width: 600,
            fontSize: 40,
            fontWeight: 800,
            lineHeight: 1.15,
            letterSpacing: -1,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {title}
        </div>
        {facts && <div style={{ fontSize: 28, fontWeight: 600, color: MUTED, whiteSpace: "nowrap" }}>{facts}</div>}
      </div>
      <div style={{ marginLeft: "auto", fontSize: 34, fontWeight: 800, color: ACCENT }}>{label}</div>
    </div>
  );
}

function Round({ block, t, nameOf }: { block: RoundBlock; t: T; nameOf: (id: string) => string }) {
  // Who is sitting out goes on the heading row, so it costs no height of its own.
  const showByes = block.byes.length > 0 && !block.continued;
  const heading =
    (block.ko ? roundTitle(t, { n: block.roundN, ko: block.ko }) : t("share.round", { n: block.roundN })) +
    (block.continued ? " · " + t("share.continued") : "");
  const resting = t("t.resting") + ": " + block.byes.map(nameOf).join(", ");
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ height: SIZE.roundHeading, display: "flex", alignItems: "center", gap: 20 }}>
        <div style={{ fontSize: 44, fontWeight: 800, color: INK, letterSpacing: -0.5 }}>
          {heading}
        </div>
        <div style={{ flex: 1, height: 2, background: LINE }} />
        {showByes && (
          <div
            style={{
              maxWidth: 470,
              fontSize: 27,
              fontWeight: 600,
              color: MUTED,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {resting}
          </div>
        )}
      </div>

      {block.matches.map((m) => (
        <MatchRow key={m.id} match={m} t={t} nameOf={nameOf} group={m.group !== undefined ? groupName(t, m.group) : null} />
      ))}

      <div style={{ height: SIZE.roundGap }} />
    </div>
  );
}

function MatchRow({ match, t, nameOf, group }: { match: Match; t: T; nameOf: (id: string) => string; group: string | null }) {
  const scored = match.scoreA !== null && match.scoreB !== null;
  const lost = (own: number | null, other: number | null) => own !== null && other !== null && own < other;
  return (
    <div
      style={{
        height: SIZE.match,
        marginBottom: SIZE.matchGap,
        display: "flex",
        alignItems: "center",
        gap: GAP,
        padding: `0 ${CARD_PAD}px`,
        borderRadius: 28,
        background: "#ffffff",
        border: `2px solid ${LINE}`,
      }}
    >
      <div
        style={{
          width: PILL,
          flexShrink: 0,
          height: 60,
          borderRadius: 18,
          background: INK,
          color: "#ffffff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 27,
          fontWeight: 800,
          whiteSpace: "nowrap",
        }}
      >
        {t("t.court", { n: match.court })}
      </div>

      <Team names={match.a.map(nameOf)} align="flex-start" dim={lost(match.scoreA, match.scoreB)} />

      <div style={{ width: CENTER, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
        <div
          style={{
            display: "flex",
            fontSize: scored ? 38 : 30,
            fontWeight: scored ? 800 : 600,
            color: scored ? ACCENT : "#a1a6b3",
            whiteSpace: "nowrap",
          }}
        >
          {scored ? `${match.scoreA}–${match.scoreB}` : "vs"}
        </div>
        {/* Group matches say which group, under the score, costing no height. */}
        {group && <div style={{ fontSize: 22, fontWeight: 600, color: MUTED, whiteSpace: "nowrap" }}>{group}</div>}
      </div>

      <Team names={match.b.map(nameOf)} align="flex-end" dim={lost(match.scoreB, match.scoreA)} />
    </div>
  );
}

/** `dim` for the side that lost, so the winners stand out. */
function Team({ names, align, dim }: { names: string[]; align: "flex-start" | "flex-end"; dim: boolean }) {
  return (
    <div style={{ width: TEAM_W, display: "flex", flexDirection: "column", alignItems: align, color: dim ? MUTED : INK }}>
      {names.map((name, i) => (
        <div
          key={i}
          style={{
            maxWidth: TEAM_W,
            fontSize: 38,
            fontWeight: 600,
            lineHeight: 1.18,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {name}
        </div>
      ))}
    </div>
  );
}

function Footer({ number, total }: { number: number; total: number }) {
  return (
    <div
      style={{
        marginTop: "auto",
        height: SIZE.footer,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderTop: `2px solid ${LINE}`,
        fontSize: 30,
        fontWeight: 600,
        color: MUTED,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ width: 18, height: 18, borderRadius: 9, background: ACCENT }} />
        <div style={{ color: INK, fontWeight: 800 }}>Bora Padel</div>
      </div>
      {total > 1 ? <div>{`${number}/${total}`}</div> : <div />}
    </div>
  );
}
