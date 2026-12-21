import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { applyAction, readClub } from "./store.ts";

/* Players' photos, one small square file each, next to the club
   (storage/padel/photos, git-ignored).

   Whatever arrives is decoded and written again as a new image. That proves it
   is a picture, and it drops everything hidden in the original: a phone photo
   carries the place it was taken. The file gets a new random name each time, so
   it can be cached for ever and can't be found by guessing. */

const DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "storage", "padel", "photos");
const SIZE = 512;
/** The page sends an already cropped square, well under this. */
const MAX_BYTES = 4 * 1024 * 1024;
const ID = /^[\w-]{20}$/;

const file = (id: string) => path.join(DIR, id + ".webp");

export async function readPhoto(id: string): Promise<Buffer | null> {
  if (!ID.test(id)) return null;
  return fs.readFile(file(id)).catch(() => null);
}

async function remember(playerId: string, photo: string | null): Promise<string | null> {
  const old = (await readClub()).players.find((p) => p.id === playerId)?.photo;
  const result = await applyAction({ type: "setPhoto", playerId, photo });
  if (!result.ok) {
    if (photo) await fs.rm(file(photo), { force: true });
    return result.error;
  }
  if (old && old !== photo && ID.test(old)) await fs.rm(file(old), { force: true });
  return null;
}

/** Saves the picture in the request as this player's photo. Returns an error
    code, or null when it worked. */
export async function savePhoto(req: Request, playerId: string): Promise<string | null> {
  const length = Number(req.headers.get("content-length"));
  if (!length || length > MAX_BYTES) return "badPhoto";
  const body = Buffer.from(await req.arrayBuffer());
  if (body.length > MAX_BYTES) return "badPhoto";
  let out: Buffer;
  try {
    out = await sharp(body, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize(SIZE, SIZE, { fit: "cover" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return "badPhoto";
  }
  const id = crypto.randomBytes(15).toString("base64url");
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(file(id), out);
  return remember(playerId, id);
}

export const removePhoto = (playerId: string) => remember(playerId, null);
