import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { readPhoto } from "./photos.ts";
import { IMAGE_WIDTH, PAD, SIZE } from "../../padel/share/paginate.ts";
import type { Key, Lang } from "../../padel/ui/i18n.ts";
import { venueName, type Tournament } from "../../padel/core/types.ts";
import { arrivalTime, leaf, longDate } from "../../padel/core/when.ts";

/* What the padel images share: colours, fonts, the logo, and the card with the
   day, hour and club. Drawn by next/og, so plain inline styles only. */

// The light padel palette (padel/padel.css): white cards on a cool grey page,
// near-black ink, one blue for what matters. The logo tile keeps its own tint.
export const PAGE = "#f3f4f8";
export const INK = "#16181d";
export const ACCENT = "#3563e9";
export const MUTED = "#676d7c";
export const LINE = "#e6e8ee";
export const TILE = "#f3f8e2";

const CARD_W = IMAGE_WIDTH - PAD * 2;

export type T = (key: Key, vars?: Record<string, string | number>) => string;

export interface Assets {
  semiBold: ArrayBuffer;
  extraBold: ArrayBuffer;
  /** The live screen's scoreboard face, for the landscape page. */
  sport: ArrayBuffer;
  logo: string;
}

let assets: Promise<Assets> | null = null;

/** Fonts and the logo, read once. Reading a 130 KB font on every request would
    be most of the time this route spends. */
export function loadAssets(): Promise<Assets> {
  if (!assets) {
    assets = (async () => {
      const dir = path.join(process.cwd(), "src", "app", "padel", "share", "fonts");
      const toBuffer = (b: Buffer): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
      const [semi, extra, sport, logo] = await Promise.all([
        fs.readFile(path.join(dir, "Geist-SemiBold.ttf")),
        fs.readFile(path.join(dir, "Geist-ExtraBold.ttf")),
        fs.readFile(path.join(dir, "ChakraPetch-Bold.ttf")),
        fs.readFile(path.join(process.cwd(), "public", "padel-logo-128.png")),
      ]);
      return {
        semiBold: toBuffer(semi),
        extraBold: toBuffer(extra),
        sport: toBuffer(sport),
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

/** A player's photo in a format the image renderer reads. */
export async function face(id: string | undefined, size = 160): Promise<string | null> {
  const webp = id ? await readPhoto(id) : null;
  if (!webp) return null;
  const png = await sharp(webp).resize(size, size).png().toBuffer();
  return "data:image/png;base64," + png.toString("base64");
}

export function Logo({ src, size }: { src: string; size: number }) {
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
export function Details({ tournament, t, lang }: { tournament: Tournament; t: T; lang: Lang }) {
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
