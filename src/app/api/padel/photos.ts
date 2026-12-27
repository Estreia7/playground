import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { applyAction, readClub } from "./store.ts";
import type { Action, Result } from "../../padel/core/actions.ts";

/* Players' photos, one small square file each, and the bigger ones of a
   tournament's winners, next to the club (storage/padel/photos, git-ignored).

   Whatever arrives is decoded and written again as a new image. That proves it
   is a picture, and it drops everything hidden in the original: a phone photo
   carries the place it was taken. The file gets a new random name each time, so
   it can be cached for ever and can't be found by guessing. */

const DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "storage", "padel", "photos");
const SIZE = 512;
const WINNERS_SIZE = 1400;
/** The page sends an already cropped square, well under this. */
const MAX_BYTES = 4 * 1024 * 1024;
const ID = /^[\w-]{20}$/;

const file = (id: string) => path.join(DIR, id + ".webp");

export async function readPhoto(id: string): Promise<Buffer | null> {
  if (!ID.test(id)) return null;
  return fs.readFile(file(id)).catch(() => null);
}

const drop = (id: string) => fs.rm(file(id), { force: true });

/** Puts `photo` (or none) in the club through `action`, then deletes the file
    it took the place of; or the new one, if the club would not have it. */
async function remember(action: Action, old: string | undefined): Promise<string | null> {
  const photo = "photo" in action ? action.photo : null;
  const result = await applyAction(action);
  if (!result.ok) {
    if (photo) await drop(photo);
    return result.error;
  }
  if (old && old !== photo && ID.test(old)) await drop(old);
  return null;
}

/** Writes the picture in the request as a new file. Its id, or null when it
    is not a picture we can read. */
async function store(req: Request, size: number, quality: number): Promise<string | null> {
  const length = Number(req.headers.get("content-length"));
  if (!length || length > MAX_BYTES) return null;
  const body = Buffer.from(await req.arrayBuffer());
  if (body.length > MAX_BYTES) return null;
  let out: Buffer;
  try {
    out = await sharp(body, { limitInputPixels: 50_000_000 }).rotate().resize(size, size, { fit: "cover" }).webp({ quality }).toBuffer();
  } catch {
    return null;
  }
  const id = crypto.randomBytes(15).toString("base64url");
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(file(id), out);
  return id;
}

async function setPlayer(playerId: string, photo: string | null) {
  const old = (await readClub()).players.find((p) => p.id === playerId)?.photo;
  return remember({ type: "setPhoto", playerId, photo }, old);
}

/** Saves the picture in the request as this player's photo. Returns an error
    code, or null when it worked. */
export async function savePhoto(req: Request, playerId: string): Promise<string | null> {
  const id = await store(req, SIZE, 82);
  return id ? setPlayer(playerId, id) : "badPhoto";
}

export const removePhoto = (playerId: string) => setPlayer(playerId, null);

async function setWinners(tournamentId: string, photo: string | null) {
  const old = (await readClub()).tournaments.find((t) => t.id === tournamentId)?.winnersPhoto;
  return remember({ type: "setWinnersPhoto", tournamentId, photo }, old);
}

/** The same for the winners of a tournament, big enough to print. */
export async function saveWinners(req: Request, tournamentId: string): Promise<string | null> {
  const id = await store(req, WINNERS_SIZE, 88);
  return id ? setWinners(tournamentId, id) : "badPhoto";
}

export const removeWinners = (tournamentId: string) => setWinners(tournamentId, null);

/** Deletes a tournament, and the photo of its winners with it. */
export async function deleteTournament(action: Extract<Action, { type: "deleteTournament" }>): Promise<Result> {
  const old = (await readClub()).tournaments.find((t) => t.id === action.tournamentId)?.winnersPhoto;
  const result = await applyAction(action);
  if (result.ok && old && ID.test(old)) await drop(old);
  return result;
}
