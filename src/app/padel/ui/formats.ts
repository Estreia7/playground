import { KNOCKOUT_PAIRS, groupShapes } from "../core/groups.ts";
import { isPairFormat, type Format } from "../core/types.ts";
import type { Key } from "./i18n.ts";

/** The formats, sorted by the first question to answer: do partners change? */
export const FORMAT_FAMILIES: { title: Key; hint: Key; formats: Format[] }[] = [
  { title: "format.family.solo", hint: "format.family.solo.hint", formats: ["americano", "mexicano"] },
  { title: "format.family.pairs", hint: "format.family.pairs.hint", formats: ["knockout", "teams", "groups"] },
];

/** Why this many players can't play this format, or null when they can. */
export function formatProblem(f: Format, players: number): Key | null {
  if (!isPairFormat(f)) return null;
  if (players % 2 === 1) return "new.needEven";
  if (f === "knockout" && !KNOCKOUT_PAIRS.includes(players / 2)) return "new.needKnockout";
  if (f === "groups" && groupShapes(players / 2).length === 0) return "new.needGroups";
  return null;
}
