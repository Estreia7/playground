"use client";

import { useState } from "react";
import { usePadel } from "../ui/PadelProvider";
import { Section } from "../ui/parts";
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
        <section className="pd-alert mb-4 rounded-2xl bg-pd-ball p-4 text-pd-navy">
          <h2 className="flex items-center gap-2.5 text-lg font-bold">
            <span className="pd-alert-dot h-3 w-3 shrink-0 rounded-full bg-pd-navy" aria-hidden="true" />
            {t("change.title")}
          </h2>
          <ul className="mt-2 space-y-1.5">
            {fresh.map((c) => (
              <li key={c.field} className="font-semibold leading-snug">
                {text(c)}
              </li>
            ))}
          </ul>
          <button type="button" onClick={dismiss} className="mt-3 min-h-11 w-full rounded-xl bg-pd-navy px-4 font-bold text-white active:opacity-90">
            {t("change.ok")}
          </button>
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
  return (
    <Section title={t("change.log")}>
      <ul className="divide-y divide-pd-line overflow-hidden rounded-2xl border border-pd-line bg-pd-card">
        {[...x.changes].reverse().map((c, i) => (
          <li key={i} className="px-4 py-3">
            <p className="leading-snug">{text(c, true)}</p>
            <p className="mt-0.5 text-sm text-pd-muted">
              {new Date(c.at).toLocaleString(lang === "pt" ? "pt-PT" : "en-GB", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
