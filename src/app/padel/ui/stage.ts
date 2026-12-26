import type { Match, Round, Tournament } from "../core/types.ts";
import { feeders, type Slot } from "../core/live.ts";
import type { Seed } from "../core/groups.ts";
import type { Key } from "./i18n.ts";

/* Names for the stages of a tournament. A knockout round is called by what it
   is — "Semi-finals", "Final" — rather than by its number, everywhere it shows:
   the round pills, the score sheet, the images sent to the group. */

type T = (key: Key, vars?: Record<string, string | number>) => string;

export const koKey = (ko: number, suffix: "" | ".short" = "") => `ko.${ko}${suffix}` as Key;

/** "1st", "2nd". */
export const ordinal = (t: T, n: number): string => (n <= 3 ? t(`ord.${n as 1 | 2 | 3}`) : t("ord.n", { n }));

/** What a knockout match is for: "Semi-finals", "3rd and 4th place". */
export function slotTitle(t: T, ko: number, place?: number): string {
  if (!place) return t(koKey(ko));
  return ko === 2 && place > 7 ? t("place.2.n", { a: place, b: place + 1 }) : t(`place.${ko}.${place}` as Key);
}

/** Who fills a side right after the groups: "1st A", "Best 2nd". */
export const seedName = (t: T, s: Pick<Seed, "place" | "group">): string =>
  s.group === null
    ? t("seed.best", { place: ordinal(t, s.place) })
    : t("live.seed", { place: ordinal(t, s.place), group: String.fromCharCode(65 + s.group) });

/** The same in full, for when no pair holds it yet: "1st in Group A". */
export const seedPlace = (t: T, s: Pick<Seed, "place" | "group">): string =>
  s.group === null
    ? t("seed.bestPlace", { place: ordinal(t, s.place) })
    : t("seed.place", { place: ordinal(t, s.place), group: String.fromCharCode(65 + s.group) });

/** "The top 2 of each group go through. So does the best 3rd." */
export function throughText(t: T, x: Pick<Tournament, "qualifiers" | "wildcards">): string {
  const q = x.qualifiers ?? 0;
  const m = x.wildcards ?? 0;
  const top = q === 1 ? t("t.throughOne") : t("t.through", { q });
  return m ? `${top} ${t(m === 1 ? "t.throughBest" : "t.throughBests", { m, p: q + 1, place: ordinal(t, q + 1) })}` : top;
}

/** A match by its own name, even when its round also holds other places. */
export const matchTitle = (t: T, r: Pick<Round, "n" | "ko">, m: Pick<Match, "place">): string =>
  r.ko ? slotTitle(t, r.ko, m.place) : t("t.round", { n: r.n });

export function roundTitle(t: T, r: Pick<Round, "n" | "ko">): string {
  return r.ko ? t(koKey(r.ko)) : t("t.round", { n: r.n });
}

/** Who will play a match that isn't drawn yet: "Winner SF 1", "Loser SF 2", "1st A". */
export function feederNames(t: T, s: Pick<Slot, "ko" | "index" | "place" | "seeds">, seed = seedName): [string, string] {
  if (s.seeds) return [seed(t, s.seeds[0]), seed(t, s.seeds[1])];
  const f = feeders(s);
  const stage = f.place === 1 ? t(koKey(f.ko, ".short")) : t("place.short", { a: f.place, b: f.place + f.ko - 1 });
  const name = (n: number) => t(f.won ? "slot.winner" : "slot.loser", { game: `${stage} ${n}` });
  return [name(f.games[0]), name(f.games[1])];
}

export const groupName = (t: T, g: number) => t("t.group", { g: String.fromCharCode(65 + g) });
