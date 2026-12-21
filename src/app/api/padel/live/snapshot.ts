import { readClub } from "../store.ts";
import { normalizeLiveCode } from "../../../padel/core/actions.ts";
import { publicTournament, type LiveSnapshot } from "../../../padel/core/live.ts";

/** What a live screen is allowed to see: one tournament and the names of the
    people playing in it — or that it is switched off, or gone. */
export async function liveSnapshot(rawCode: string): Promise<LiveSnapshot> {
  const code = normalizeLiveCode(rawCode);
  const club = await readClub();
  const t = club.tournaments.find((x) => x.live?.code === code);
  if (!t) return { state: "missing" };
  if (!t.live?.on) return { state: "off", name: t.name };
  if (t.status === "pending") return { state: "waiting", name: t.name };
  const ids = new Set(t.playerIds);
  const names = Object.fromEntries(club.players.filter((p) => ids.has(p.id)).map((p) => [p.id, p.name]));
  return { state: "on", tournament: publicTournament(t), names };
}
