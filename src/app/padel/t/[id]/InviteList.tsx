"use client";

import { useState } from "react";
import { errorText, usePadel } from "../../ui/PadelProvider";
import { IconChat, IconCheck, IconClock, IconCopy, IconMail } from "../../ui/art";
import { inviteUrl, mailLink, whatsappLink } from "../../ui/contact";
import { Avatar } from "../../ui/Avatar";
import { arrivalTime, longDate } from "../../core/when.ts";
import { isPairFormat, venueName, type Player, type Tournament } from "../../core/types.ts";

/* Everyone invited: who has confirmed, and the ways to reach who hasn't. The
   same list before the draw and after it. */

export function InviteList({
  tournament: x,
  onEdit,
  onReplace,
}: {
  tournament: Tournament;
  onEdit: (p: Player) => void;
  /** Left out once there are results. */
  onReplace?: (playerId: string) => void;
}) {
  const { club, t, act, lang } = usePadel();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const invites = x.invites ?? {};
  const venue = venueName(x.venue);
  const pairs = isPairFormat(x.format);
  const playerOf = (id: string) => club?.players.find((p) => p.id === id);

  const when = (iso: string) =>
    new Date(iso).toLocaleString(lang === "pt" ? "pt-PT" : "en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  async function run(action: Parameters<typeof act>[0]) {
    setBusy(true);
    setError("");
    const r = await act(action);
    setBusy(false);
    if (!r.ok) setError(errorText(t, r.error));
  }

  // Older tournaments may lack a day, an hour or a place: those lines are left out.
  const message = (p: Player, url: string) => {
    const details = [
      x.date && t("invite.msgDate", { date: longDate(x.date, lang) }),
      x.time && t("invite.msgTime", { time: x.time }),
      venue && t("invite.msgVenue", { venue }),
    ].filter(Boolean);
    return [
      t("invite.message", { name: p.name.split(" ")[0], tournament: x.name }),
      details.join("\n"),
      x.time && t("when.arrive", { time: arrivalTime(x.time) }),
      t("invite.msgConfirm", { url }),
    ]
      .filter(Boolean)
      .join("\n\n");
  };

  async function copy(id: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(id);
      window.setTimeout(() => setCopied((c) => (c === id ? null : c)), 1800);
    } catch {
      window.prompt(t("invite.copyPrompt"), url);
    }
  }

  const row = (id: string) => {
    const p = playerOf(id);
    const inv = invites[id];
    if (!p || !inv) return null;
    const url = inviteUrl(inv.token);
    const yes = !!inv.acceptedAt;
    const action = "flex h-11 w-11 items-center justify-center rounded-xl border border-pd-line text-pd-ink2 active:bg-pd-sunken";
    return (
      <li key={id} className="px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="relative shrink-0" aria-hidden>
            <Avatar name={p.name} photo={p.photo} size={40} />
            <span
              className={`absolute -bottom-0.5 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-pd-card text-white ${yes ? "bg-pd-good" : "bg-pd-faint"}`}
            >
              {yes ? <IconCheck size={11} /> : <IconClock size={11} />}
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-semibold">{p.name}</span>
            <span className={`block text-sm ${yes ? "text-pd-good" : "text-pd-muted"}`}>
              {yes ? t("invite.confirmedAt", { when: when(inv.acceptedAt!) }) : t("invite.waiting")}
            </span>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => run({ type: "setConfirmed", tournamentId: x.id, playerId: id, on: !yes })}
            aria-label={t(yes ? "invite.unmarkAria" : "invite.markAria", { name: p.name })}
            className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl text-sm font-semibold disabled:opacity-60 ${
              yes
                ? "px-2 text-pd-muted active:bg-pd-sunken"
                : "border border-pd-accent/40 bg-pd-accent-soft px-3.5 text-pd-accent active:brightness-95"
            }`}
          >
            {!yes && <IconCheck size={16} />}
            {yes ? t("invite.unmark") : t("invite.mark")}
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-2 min-[390px]:pl-12">
          {p.phone && (
            <a
              href={whatsappLink(p.phone, message(p, url))}
              target="_blank"
              rel="noreferrer"
              className={action}
              aria-label={t("invite.whatsapp", { name: p.name })}
            >
              <IconChat size={19} />
            </a>
          )}
          {p.email && (
            <a
              href={mailLink(p.email, t("invite.subject", { tournament: x.name }), message(p, url))}
              className={action}
              aria-label={t("invite.email", { name: p.name })}
            >
              <IconMail size={19} />
            </a>
          )}
          <button type="button" onClick={() => copy(id, url)} className={action} aria-label={t("invite.copy", { name: p.name })}>
            {copied === id ? <IconCheck size={19} className="text-pd-good" /> : <IconCopy size={19} />}
          </button>
          {!p.phone && !p.email && (
            <button
              type="button"
              onClick={() => onEdit(p)}
              className="min-h-11 whitespace-nowrap rounded-xl px-2 text-sm font-semibold text-pd-accent active:bg-pd-sunken"
            >
              {t("invite.addContact")}
            </button>
          )}
          {onReplace && (
            <button
              type="button"
              onClick={() => onReplace(id)}
              aria-label={t("replace.aria", { name: p.name })}
              className="-mr-2 ml-auto min-h-11 whitespace-nowrap rounded-xl px-2 text-sm font-semibold text-pd-muted active:bg-pd-sunken sm:mr-0"
            >
              {t("replace.button")}
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <>
      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-pd-danger/10 px-4 py-3 text-pd-danger">
          {error}
        </p>
      )}
      {pairs ? (
        <div className="space-y-3">
          {(x.teams ?? []).map((pair, i) => (
            <div key={pair.join()} className="overflow-hidden rounded-2xl border border-pd-line bg-pd-card">
              <p className="border-b border-pd-line bg-pd-sunken/60 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-pd-muted">
                {t("new.team", { n: i + 1 })}
              </p>
              <ul className="divide-y divide-pd-line">{pair.map(row)}</ul>
            </div>
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-pd-line overflow-hidden rounded-2xl border border-pd-line bg-pd-card">{x.playerIds.map(row)}</ul>
      )}
    </>
  );
}
