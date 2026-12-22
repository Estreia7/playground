import type { Match, Round } from "../core/types.ts";
import { feeders, type Slot } from "../core/live.ts";
import type { Key } from "./i18n.ts";

/* Names for the stages of a tournament. A knockout round is called by what it
   is — "Semi-finals", "Final" — rather than by its number, everywhere it shows:
   the round pills, the score sheet, the images sent to the group. */

type T = (key: Key, vars?: Record<string, string | number>) => string;

export const koKey = (ko: number, suffix: "" | ".short" = "") => `ko.${ko}${suffix}` as Key;

/** What a knockout match is for: "Semi-finals", "3rd and 4th place". */
export const slotTitle = (t: T, ko: number, place?: number): string => t(place ? (`place.${ko}.${place}` as Key) : koKey(ko));

/** A match by its own name, even when its round also holds other places. */
export const matchTitle = (t: T, r: Pick<Round, "n" | "ko">, m: Pick<Match, "place">): string =>
  r.ko ? slotTitle(t, r.ko, m.place) : t("t.round", { n: r.n });

export function roundTitle(t: T, r: Pick<Round, "n" | "ko">): string {
  return r.ko ? t(koKey(r.ko)) : t("t.round", { n: r.n });
}

/** Who will play a match that isn't drawn yet: "Winner SF 1", "Loser SF 2". */
export function feederNames(t: T, s: Pick<Slot, "ko" | "index" | "place">): [string, string] {
  const f = feeders(s);
  const stage = f.place === 1 ? t(koKey(f.ko, ".short")) : t("place.short", { a: f.place, b: f.place + f.ko - 1 });
  const name = (n: number) => t(f.won ? "slot.winner" : "slot.loser", { game: `${stage} ${n}` });
  return [name(f.games[0]), name(f.games[1])];
}

export const groupName = (t: T, g: number) => t("t.group", { g: String.fromCharCode(65 + g) });
