"use client";

import { useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePadel } from "./PadelProvider";
import { destinations } from "./nav";
import { Medal } from "./art";

/* Small shared pieces. Everything is sized for a thumb: 48px touch targets,
   16px+ text, numbers in tabular figures so columns of scores line up. */

export function LangToggle() {
  const { lang, setLang } = usePadel();
  return (
    <div className="flex rounded-lg border border-pd-line p-0.5 text-xs font-semibold">
      {(["pt", "en"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`min-h-9 rounded-md px-2.5 uppercase ${lang === l ? "bg-pd-sunken text-pd-ink" : "text-pd-muted"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

export function TopBar({ title, back, right, icon }: { title: string; back?: string; right?: React.ReactNode; icon?: React.ReactNode }) {
  const { t } = usePadel();
  return (
    <header className="sticky top-0 z-20 border-b border-pd-line bg-pd-page/90 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex h-14 max-w-xl items-center gap-2 px-4 lg:h-16 lg:max-w-6xl 2xl:max-w-[88rem] lg:px-8">
        {back && (
          <Link
            href={back}
            aria-label={t("back")}
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-2xl text-pd-muted active:bg-pd-sunken"
          >
            ‹
          </Link>
        )}
        {icon}
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold tracking-tight lg:text-2xl">{title}</h1>
        {right}
      </div>
    </header>
  );
}

export function BottomNav() {
  const { t } = usePadel();
  const path = usePathname() ?? "";
  return (
    <nav
      aria-label={t("nav.label")}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-pd-line bg-pd-page/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <div className="mx-auto flex max-w-xl">
        {destinations.map(({ href, label, Icon, active }) => {
          const on = active(path);
          return (
            <Link
              key={href}
              href={href}
              className={`flex h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                on ? "text-pd-accent" : "text-pd-muted"
              }`}
            >
              <span className="relative flex h-7 items-center" aria-hidden>
                <Icon size={24} />
                {on && <span key={path} className="pd-pop absolute -right-1.5 -top-0.5 h-2 w-2 rounded-full bg-pd-accent" />}
              </span>
              {t(label)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

const wideQuery = "(min-width: 1024px)";
/** A computer-sized screen. False while the server renders. */
export function useWide() {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(wideQuery);
      m.addEventListener("change", notify);
      return () => m.removeEventListener("change", notify);
    },
    () => window.matchMedia(wideQuery).matches,
    () => false,
  );
}

// Fetched only on a computer, so no phone downloads the animation behind it.
const Dock = dynamic(() => import("./Dock"), { ssr: false });

/** Page body with room for the bottom nav: one column on a phone, the width of
    the screen on a computer, where every organiser's page also has the dock. */
export function Page({ children, nav = true }: { children: React.ReactNode; nav?: boolean }) {
  const wide = useWide();
  return (
    <>
      <main className={`mx-auto max-w-xl px-4 pt-4 lg:max-w-6xl 2xl:max-w-[88rem] lg:px-8 lg:pb-36 lg:pt-8 ${nav ? "pb-28" : "pb-10"}`}>
        {children}
      </main>
      {wide && <Dock />}
    </>
  );
}

export function Loading() {
  const { t, loadError, reload } = usePadel();
  if (loadError) {
    return (
      <div className="py-16 text-center">
        <p className="text-pd-muted">{t("error.load")}</p>
        <button onClick={reload} className="mt-4 min-h-12 rounded-xl bg-pd-sunken px-5 font-semibold">
          {t("retry")}
        </button>
      </div>
    );
  }
  return <p className="py-16 text-center text-pd-muted">{t("loading")}</p>;
}

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
}) {
  const { t } = usePadel();
  const btn = "flex h-12 w-12 items-center justify-center rounded-xl bg-pd-sunken text-2xl font-bold active:bg-pd-line-strong disabled:opacity-30";
  return (
    <div className="flex items-center gap-3" role="group" aria-label={label}>
      <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={t("stepper.less")}>
        −
      </button>
      <span className="min-w-10 text-center text-2xl font-bold tabular-nums">{value}</span>
      <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={t("stepper.more")}>
        +
      </button>
    </div>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-pd-muted">{title}</h2>
        {aside && <span className="text-sm text-pd-muted">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** A finishing place: a drawn medal for the top three, the number after that. */
export function Place({ place, size = 26 }: { place: number; size?: number }) {
  if (place >= 1 && place <= 3) return <Medal place={place as 1 | 2 | 3} size={size} />;
  return (
    <span className="inline-flex items-center justify-center tabular-nums text-pd-muted" style={{ width: size, height: size }}>
      {place}
    </span>
  );
}
