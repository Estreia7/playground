"use client";

import { useState } from "react";
import { usePadel } from "../ui/PadelProvider";
import { Fold } from "./Fold";
import { netChanges } from "../core/changes.ts";
import { shortDate, longDate } from "../core/when.ts";
import { venueName, type Change, type Format, type Tournament } from "../core/types.ts";

/* When the organiser changes the name, club, day, hour or format, the player is told
   at the top of their page, and it keeps pulsing until they say they saw it.
   What they have seen is remembered on their phone. */

const seenKey = (token: string) => `padel-changes-seen:${token}`;

function useChangeText() {
  const { t, lang } = usePadel();
  return (c: Change, short = false) => {
    const show = (v: string) =>
      c.field === "format"
        ? t(`format.${v as Format}`)
        : c.field === "venue"
          ? (venueName(v) ?? v)
          : c.field === "date"
            ? (short ? shortDate : longDate)(v, lang)
            : v;
    return c.from ? t(`change.${c.field}`, { from: show(c.from), to: show(c.to) }) : t(`change.${c.field}.set`, { to: show(c.to) });
  };
}

export function ChangeAlert({ tournament: x, token }: { tournament: Tournament; token: string }) {
  const { t } = usePadel();
  const text = useChangeText();
  const [since, setSince] = useState(() => {
    try {
      return localStorage.getItem(seenKey(token)) ?? "";
    } catch {
      return "";
    }
  });
  const fresh = x.status === "finished" ? [] : netChanges(x.changes, since);

  function dismiss() {
    const last = x.changes?.at(-1)?.at ?? "";
    try {
      localStorage.setItem(seenKey(token), last);
    } catch {
      // storage blocked: closed for this visit only
    }
    setSince(last);
  }

  return (
    // Always present, so a change arriving while the page is open is read out.
    <div role="status">
      {fresh.length > 0 && (
        <section className="pd-alert mb-4 rounded-2xl bg-pd-ball py-3 pl-4 pr-3 text-pd-navy">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2.5 text-lg font-bold">
              <span className="pd-alert-dot h-3 w-3 shrink-0 rounded-full bg-pd-navy" aria-hidden="true" />
              {t("change.title")}
            </h2>
            <button type="button" onClick={dismiss} className="min-h-11 shrink-0 rounded-xl bg-pd-navy px-5 font-bold text-white active:opacity-90">
              {t("change.ok")}
            </button>
          </div>
          <ul className="mt-1.5 space-y-1 pr-1 text-[0.9375rem]">
            {fresh.map((c, i) => (
              <li key={i} className="font-semibold leading-snug">
                {text(c)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Every change, newest first, for whoever wants to check later. */
export function ChangeLog({ tournament: x }: { tournament: Tournament }) {
  const { t, lang } = usePadel();
  const text = useChangeText();
  if (!x.changes?.length) return null;
  const when = (iso: string) =>
    new Date(iso).toLocaleString(lang === "pt" ? "pt-PT" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <Fold title={t("change.log")} hint={t("change.last", { when: when(x.changes.at(-1)!.at) })}>
      <ul className="divide-y divide-pd-line">
        {[...x.changes].reverse().map((c, i) => (
          <li key={i} className="py-2">
            <p className="text-sm leading-snug">{text(c, true)}</p>
            <p className="text-xs text-pd-muted">{when(c.at)}</p>
          </li>
        ))}
      </ul>
    </Fold>
  );
}
