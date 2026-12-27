"use client";

import { usePadel } from "./PadelProvider";
import { IconTrophy } from "./art";

/* Who won, with their photo once there is one. The organiser's page adds what
   can be done with it; the players' pages only show it. */

export function WinnersCard({
  names,
  photo,
  empty,
  children,
  className = "",
}: {
  names: string[];
  photo?: string;
  /** Takes the photo's place while there is none. */
  empty?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const { t } = usePadel();
  const picture = photo ? (
    // eslint-disable-next-line @next/next/no-img-element -- already the right size, from our own store
    <img src={`/api/padel/photo/${photo}`} alt={t("win.alt", { names: names.join(", ") })} className="aspect-square w-full object-cover" />
  ) : (
    empty
  );
  return (
    <section className={`@container overflow-hidden rounded-3xl border border-pd-line bg-pd-card ${className}`}>
      <div className={picture ? "@xl:grid @xl:grid-cols-[17rem_minmax(0,1fr)]" : ""}>
        {picture}
        <div className="flex min-w-0 flex-col justify-center p-4 @xl:p-6">
          <p className="flex items-center gap-2 text-base font-bold text-pd-accent">
            <IconTrophy size={20} className="shrink-0" />
            {t(names.length > 1 ? "win.champions" : "win.first")}
          </p>
          <h2 className="mt-1 text-2xl font-bold leading-tight tracking-tight @xl:text-3xl">
            {names.map((n) => (
              <span key={n} className="block break-words">
                {n}
              </span>
            ))}
          </h2>
          {children}
        </div>
      </div>
    </section>
  );
}
