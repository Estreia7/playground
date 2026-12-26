import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { A4 } from "../../padel/share/overview.ts";

/* The scene behind the landscape page: a court at night. A real photo
   (padel/share/court.txt) with the rackets against the net across the top; its
   own blue turf runs on down the page, and the matches lie on it. Floodlights
   fall from the corners.

   It only depends on how tall the top is, so each one is made once and kept. */

const W: number = A4.width;
const H: number = A4.height;
const NAVY = "#050c33";

/* Where things are in the photo. */
const PHOTO = { width: 1080, height: 1620 };
const RACKETS = { top: 806, height: 400 };
const TURF = { top: 1236, height: 384 };

const svg = (inner: string, w = W, h = H) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${inner}</svg>`);

async function draw(header: number): Promise<string> {
  const photo = await fs.readFile(path.join(process.cwd(), "src", "app", "padel", "share", "court.jpg"));

  // The turf, from where the net meets it to the bottom of the page.
  const turfTop = header - 40;
  const turfH = H - turfTop;
  const turf = await sharp(photo)
    .extract({ left: 0, width: PHOTO.width, ...TURF })
    .resize(W, turfH, { fit: "fill" })
    .modulate({ brightness: 0.66, saturation: 0.9 })
    .linear(1.35, -22)
    .toBuffer();
  // Its grain, lost in the blur of the photo.
  const grain = await sharp({ create: { width: W, height: turfH, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 26 } } })
    .greyscale()
    .blur(0.7)
    .png()
    .toBuffer();

  // The rackets between the title and the day, fading into the dark on both
  // sides, and into the turf below.
  const k = (header + 26) / RACKETS.height;
  const [w, h] = [Math.round(PHOTO.width * k), Math.round(RACKETS.height * k)];
  const fade = svg(
    `<defs><linearGradient id="x"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.1" stop-color="#fff" stop-opacity="0.08"/><stop offset="0.22" stop-color="#fff" stop-opacity="0.5"/><stop offset="0.36" stop-color="#fff"/><stop offset="0.62" stop-color="#fff"/><stop offset="0.8" stop-color="#fff" stop-opacity="0.42"/><stop offset="0.92" stop-color="#fff" stop-opacity="0.1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
     <linearGradient id="y" x2="0" y2="1"><stop offset="0.78" stop-color="#fff"/><stop offset="0.9" stop-color="#fff" stop-opacity="0.55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
     <mask id="m"><rect width="${w}" height="${h}" fill="url(#x)"/></mask></defs><rect width="${w}" height="${h}" fill="url(#y)" mask="url(#m)"/>`,
    w,
    h,
  );
  const rackets = await sharp(photo)
    .extract({ left: 0, width: PHOTO.width, ...RACKETS })
    .resize(w, h)
    .modulate({ brightness: 1.08, saturation: 1.1 })
    .ensureAlpha()
    .composite([{ input: fade, blend: "dest-in" }])
    .png()
    .toBuffer();

  const night = svg(
    `<defs><linearGradient id="n" x2="0" y2="1"><stop offset="0" stop-color="${NAVY}"/><stop offset="${turfTop / H}" stop-color="#08196a"/>
     <stop offset="${(turfTop + 90) / H}" stop-color="#0a1f7a" stop-opacity="0.6"/><stop offset="${(turfTop + 280) / H}" stop-color="#0a1f7a" stop-opacity="0"/></linearGradient>
     <linearGradient id="d" x2="0" y2="1"><stop offset="0.6" stop-color="${NAVY}" stop-opacity="0"/><stop offset="1" stop-color="${NAVY}" stop-opacity="0.85"/></linearGradient></defs>
     <rect width="${W}" height="${H}" fill="url(#n)"/><rect width="${W}" height="${H}" fill="url(#d)"/>`,
  );
  const lights = svg(
    `<defs><filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="34"/></filter>
     <linearGradient id="b" x2="0" y2="1"><stop offset="0" stop-color="#cfe0ff" stop-opacity="0.75"/><stop offset="1" stop-color="#7fa4ff" stop-opacity="0"/></linearGradient>
     <radialGradient id="g"><stop offset="0" stop-color="#f3f8ff" stop-opacity="0.8"/><stop offset="0.25" stop-color="#a9c6ff" stop-opacity="0.35"/><stop offset="1" stop-color="#5f8cff" stop-opacity="0"/></radialGradient></defs>
     <g filter="url(#soft)"><path d="M-20 -30 L60 -30 L860 ${H} L300 ${H} Z" fill="url(#b)"/><path d="M${W + 20} -30 L${W - 60} -30 L${W - 900} ${H} L${W - 340} ${H} Z" fill="url(#b)" opacity="0.8"/></g>
     <circle cx="10" cy="-10" r="330" fill="url(#g)"/><circle cx="${W - 10}" cy="-10" r="260" fill="url(#g)" opacity="0.7"/>`,
  );

  const out = await sharp({ create: { width: W, height: H, channels: 3, background: NAVY } })
    .composite([
      { input: turf, left: 0, top: turfTop },
      { input: grain, left: 0, top: turfTop, blend: "soft-light" },
      { input: night, left: 0, top: 0 },
      { input: rackets, left: Math.round(W - w - (header > 240 ? 40 : 210)), top: 0 },
      { input: lights, left: 0, top: 0, blend: "screen" },
    ])
    .jpeg({ quality: 88 })
    .toBuffer();
  return "data:image/jpeg;base64," + out.toString("base64");
}

const made = new Map<number, Promise<string>>();

export function arena(header: number): Promise<string> {
  let scene = made.get(header);
  if (!scene) {
    // A failed one is not remembered.
    scene = draw(header).catch((error) => {
      made.delete(header);
      throw error;
    });
    made.set(header, scene);
  }
  return scene;
}
