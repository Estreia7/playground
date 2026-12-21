import type { Change } from "./types.ts";

/** What is different for someone who last looked at `since`, one line per
    field. An hour moved twice reads as one move, and an hour moved and put
    back is no change at all. Without `since`, everything counts. */
export function netChanges(all: readonly Change[] = [], since = ""): Change[] {
  const out = new Map<Change["field"], Change>();
  for (const c of all) {
    if (c.at <= since) continue;
    const first = out.get(c.field);
    out.set(c.field, first ? { ...c, from: first.from } : c);
  }
  return [...out.values()].filter((c) => c.from !== c.to);
}
