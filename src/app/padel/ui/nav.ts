import { IconBars, IconPeople, IconRacket, IconTag, IconTrophy } from "./art";
import type { Key } from "./i18n.ts";

/** The app's five places, for the phone's tab bar and the desktop dock. */
export const destinations: {
  href: string;
  label: Key;
  Icon: (p: { size?: number }) => React.ReactNode;
  active: (path: string) => boolean;
}[] = [
  { href: "/padel", label: "nav.tournaments", Icon: IconRacket, active: (p) => p === "/padel" || p.startsWith("/padel/t/") },
  { href: "/padel/ranking", label: "nav.ranking", Icon: IconTrophy, active: (p) => p.startsWith("/padel/ranking") },
  { href: "/padel/stats", label: "nav.stats", Icon: IconBars, active: (p) => p.startsWith("/padel/stats") },
  { href: "/padel/players", label: "nav.players", Icon: IconPeople, active: (p) => p.startsWith("/padel/players") },
  { href: "/padel/rackets", label: "nav.rackets", Icon: IconTag, active: (p) => p.startsWith("/padel/rackets") },
];
