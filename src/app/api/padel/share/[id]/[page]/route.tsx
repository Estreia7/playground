import { ImageResponse } from "next/og";
import { readClub } from "../../../store.ts";
import { ACCENT, Details, INK, LINE, Logo, MUTED, PAGE, face, loadAssets, type Assets, type T } from "../../../imageParts.tsx";
import { requireOrganiser, unauthorized } from "../../../auth.ts";
import { IMAGE_WIDTH, PAD, SIZE, hasDetails, paginate, type RoundBlock, type SharePage } from "../../../../../padel/share/paginate.ts";
import { translate, type Key, type Lang } from "../../../../../padel/ui/i18n.ts";
import { venueName, type Club, type Match, type Tournament } from "../../../../../padel/core/types.ts";
import { shortDate } from "../../../../../padel/core/when.ts";
import { BracketDrawing } from "../../../bracketImage.tsx";
import { arena } from "../../../arena.ts";
import { OverviewPage } from "../../../overviewImage.tsx";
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

/* The card, from the outside in. These add up to the page width, which is what
   fixes how much room a name has. */
const CARD_W = IMAGE_WIDTH - PAD * 2; // 968
const CARD_PAD = 22;
const GAP = 18;
const PILL = 138;
const CENTER = 110;
const TEAM_W = (CARD_W - 4 - CARD_PAD * 2 - PILL - CENTER - GAP * 3) / 2; // 309, the 4 being the border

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

  const image = current.overview ? (
    <OverviewPage tournament={tournament} layout={current.overview} arena={await arena(current.overview.header)} faces={await facesOf(club, tournament)} assets={a} t={t} lang={lang} nameOf={nameOf} />
  ) : (
    <Sheet club={club} tournament={tournament} page={current} assets={a} t={t} lang={lang} nameOf={nameOf} />
  );
  return new ImageResponse(image, {
    width: current.width,
    height: current.height,
    fonts: [
      { name: "Geist", data: a.semiBold, weight: 600, style: "normal" },
      { name: "Geist", data: a.extraBold, weight: 800, style: "normal" },
      { name: "Chakra", data: a.sport, weight: 700, style: "normal" },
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

/** The players' photos, by id, for those who have one. */
async function facesOf(club: Club, x: Tournament): Promise<Record<string, string>> {
  const all = await Promise.all(x.playerIds.map(async (id) => [id, await face(club.players.find((p) => p.id === id)?.photo)] as const));
  return Object.fromEntries(all.flatMap(([id, src]) => (src ? [[id, src]] : [])));
}

/* ── the image ─────────────────────────────────────────────── */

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

      {page.bracket && <BracketDrawing tournament={tournament} t={t} nameOf={nameOf} />}
      {page.blocks.map((block) => (
        <Round key={block.roundN + (block.continued ? "c" : "")} block={block} t={t} nameOf={nameOf} />
      ))}

      <Footer number={page.number} total={page.total} />
    </div>
  );
}

function roundsLabel(page: SharePage, t: T): string {
  if (page.bracket) return t("t.knockout");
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

function SlimHeader({ logo, title, facts, label }: { logo: string; title: string; facts: string; label: string }) {
  return (
    <div style={{ height: SIZE.slimHeader, display: "flex", alignItems: "center", gap: 22 }}>
      <Logo src={logo} size={76} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
        <div
          style={{
            width: "100%",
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
        {facts && (
          <div style={{ width: "100%", fontSize: 28, fontWeight: 600, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {facts}
          </div>
        )}
      </div>
      <div style={{ marginLeft: "auto", fontSize: 34, fontWeight: 800, color: ACCENT, whiteSpace: "nowrap", flexShrink: 0 }}>{label}</div>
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
        <MatchRow key={m.id} match={m} t={t} nameOf={nameOf} group={m.group !== undefined ? groupName(t, m.group) : m.place ? t("place.short", { a: m.place, b: m.place + (block.ko ?? 2) - 1 }) : null} />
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
