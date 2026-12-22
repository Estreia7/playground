import type { Change } from "./types.ts";

/** What is different for someone who last looked at `since`, one line per
    field. An hour moved twice reads as one move, and an hour moved and put
    back is no change at all. Without `since`, everything counts. */
export function netChanges(all: readonly Change[] = [], since = ""): Change[] {
  const out = new Map<string, Change>();
  for (const c of all) {
    if (c.at <= since) continue;
    // Each player replaced is news of its own.
    const key = c.field === "player" ? `player ${c.at} ${c.from}` : c.field;
    const first = out.get(key);
    out.set(key, first ? { ...c, from: first.from } : c);
  }
  return [...out.values()].filter((c) => c.from !== c.to);
}
