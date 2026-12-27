import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { readPhoto } from "./photos.ts";

/* The scene behind the winners: the same court at night as the landscape page
   (arena.ts), upright, with their photo melting into it. Without a photo of
   the winners, the rackets against the net take its place. */

const NAVY = "#050c33";
const COURT = { width: 1080, turf: { top: 1236, height: 384 }, rackets: { top: 470, height: 760 } };

export interface Scene {
  width: number;
  height: number;
  /** Where the square photo goes. */
  photo: { left: number; size: number };
  /** Fades into the page on its left as well as at the bottom. */
  side: boolean;
}

export async function podiumScene(photo: string | undefined, s: Scene): Promise<string> {
  const { width: W, height: H } = s;
  const { left, size } = s.photo;
  const svg = (inner: string, w = W, h = H) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${inner}</svg>`);
  const [court, own] = await Promise.all([
    fs.readFile(path.join(process.cwd(), "src", "app", "padel", "share", "court.jpg")),
    photo ? readPhoto(photo) : null,
  ]);

  const turfTop = Math.round(size * 0.72);
  const turf = await sharp(court)
    .extract({ left: 0, width: COURT.width, ...COURT.turf })
    .resize(W, H - turfTop, { fit: "fill" })
    .modulate({ brightness: 0.6, saturation: 0.9 })
    .linear(1.3, -20)
    .toBuffer();

  const fade = svg(
    `<defs><linearGradient id="y" x2="0" y2="1"><stop offset="0.5" stop-color="#fff"/><stop offset="0.72" stop-color="#fff" stop-opacity="0.42"/><stop offset="0.88" stop-color="#fff" stop-opacity="0.1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
     <linearGradient id="x"><stop offset="0" stop-color="#fff" stop-opacity="${s.side ? 0 : 1}"/><stop offset="0.12" stop-color="#fff" stop-opacity="${s.side ? 0.35 : 1}"/><stop offset="0.3" stop-color="#fff"/></linearGradient>
     <mask id="m"><rect width="${size}" height="${size}" fill="url(#x)"/></mask></defs><rect width="${size}" height="${size}" fill="url(#y)" mask="url(#m)"/>`,
    size,
    size,
  );
  const picture = own
    ? sharp(own).resize(size, size)
    : sharp(court)
        .extract({ left: 0, width: COURT.width, ...COURT.rackets })
        .resize(size, size, { fit: "cover" })
        .modulate({ brightness: 0.55 });
  const shown = await picture
    .ensureAlpha()
    .composite([{ input: fade, blend: "dest-in" }])
    .png()
    .toBuffer();

  const night = svg(
    `<defs><linearGradient id="n" x2="0" y2="1"><stop offset="0" stop-color="${NAVY}"/><stop offset="${turfTop / H}" stop-color="#08196a"/>
     <stop offset="${Math.min(1, (turfTop + 420) / H)}" stop-color="#0a1f7a" stop-opacity="0.25"/><stop offset="1" stop-color="${NAVY}" stop-opacity="0.8"/></linearGradient></defs>
     <rect width="${W}" height="${H}" fill="url(#n)"/>`,
  );
  // The top a little darker, so the logo and the name read on any photo.
  const top = svg(
    `<defs><linearGradient id="t" x2="0" y2="1"><stop offset="0" stop-color="${NAVY}" stop-opacity="0.72"/><stop offset="1" stop-color="${NAVY}" stop-opacity="0"/></linearGradient></defs>
     <rect width="${W}" height="250" fill="url(#t)"/>`,
  );
  // On the page the names sit over the photo's left side.
  const words = svg(
    `<defs><radialGradient id="w" cx="0.12" cy="0.9" r="0.9"><stop offset="0.35" stop-color="${NAVY}" stop-opacity="0.8"/><stop offset="1" stop-color="${NAVY}" stop-opacity="0"/></radialGradient>
     <linearGradient id="d" x2="0" y2="1"><stop offset="0.78" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="k"><rect width="${W}" height="${size + 200}" fill="url(#d)"/></mask></defs>
     <rect width="${Math.round(W * 0.66)}" height="${size + 200}" fill="url(#w)" mask="url(#k)"/>`,
  );
  const lights = svg(
    `<defs><filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="34"/></filter>
     <linearGradient id="b" x2="0" y2="1"><stop offset="0" stop-color="#cfe0ff" stop-opacity="0.5"/><stop offset="1" stop-color="#7fa4ff" stop-opacity="0"/></linearGradient></defs>
     <g filter="url(#soft)"><path d="M-20 -30 L40 -30 L${W * 0.62} ${H} L${W * 0.12} ${H} Z" fill="url(#b)"/></g>`,
  );

  const out = await sharp({ create: { width: W, height: H, channels: 3, background: NAVY } })
    .composite([
      { input: turf, left: 0, top: turfTop },
      { input: night, left: 0, top: 0 },
      ...(s.side ? [{ input: lights, left: 0, top: 0, blend: "screen" as const }] : []),
      { input: shown, left, top: 0 },
      { input: top, left: 0, top: 0 },
      ...(s.side ? [{ input: words, left: 0, top: 0 }] : []),
    ])
    .jpeg({ quality: 90 })
    .toBuffer();
  return "data:image/jpeg;base64," + out.toString("base64");
}
