"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { errorText, usePadel } from "../../ui/PadelProvider";
import { Page, Section, TopBar } from "../../ui/parts";
import { IconChat, IconCheck, IconClock, IconCopy, IconImage, IconMail, IconPin } from "../../ui/art";
import { inviteUrl, mailLink, whatsappLink } from "../../ui/contact";
import { Avatar } from "../../ui/Avatar";
import { EditableDetails } from "../../ui/EditTournament";
import { arrivalTime, longDate } from "../../core/when.ts";
import { PosterSheet } from "../../share/PosterSheet";
import { PlayerSheet } from "../../players/PlayersView";
import { RulesFold } from "../../ui/Rules";
import { isPairFormat, venueName, type Player, type Tournament } from "../../core/types.ts";

/* A tournament waiting for its players. Each one has a personal link; the
   organiser sends it from here (WhatsApp or email, whichever the player has,
   or by copying it), watches the confirmations come in, and can mark someone
   who said yes in person. The draw happens by itself on the last yes — or now,
   if the organiser won't wait. */

export function PendingView({ tournament: x }: { tournament: Tournament }) {
  const { club, t, act, lang } = usePadel();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [poster, setPoster] = useState(false);
  const [editing, setEditing] = useState<Player | null>(null);

  // Arriving from the long "new tournament" form can leave the page part-way down.
  // (Braces matter: newer browsers return a promise from scrollTo.)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const invites = x.invites ?? {};
  const confirmed = x.playerIds.filter((id) => invites[id]?.acceptedAt).length;
  const total = x.playerIds.length;
  const venue = venueName(x.venue);
  const pairs = isPairFormat(x.format);
  // On desktop the short left column is centred against the invites. A long list
  // would push it off the screen, so there it stays at the top.
  const centred = total <= 6;
  const playerOf = (id: string) => club?.players.find((p) => p.id === id);

  const when = (iso: string) =>
    new Date(iso).toLocaleString(lang === "pt" ? "pt-PT" : "en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  async function run(action: Parameters<typeof act>[0], after?: () => void) {
    setBusy(true);
    setError("");
    const r = await act(action);
    setBusy(false);
    if (r.ok) after?.();
    else setError(errorText(t, r.error));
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
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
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
              onClick={() => setEditing(p)}
              className="min-h-11 rounded-xl px-2 text-sm font-semibold text-pd-accent active:bg-pd-sunken"
            >
              {t("invite.addContact")}
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <>
      <TopBar title={x.name} back="/padel" />
      <Page nav={false}>
        <div
          className={`lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-x-10 ${centred ? "lg:grid-rows-[1fr_auto_auto_1fr]" : "lg:grid-rows-[0_auto_auto_1fr]"}`}
        >
          {/* lg:mt-7 is the height of the invites' heading, so the centring is on their card. */}
          <div
            className={`mb-6 overflow-hidden rounded-3xl border border-pd-line bg-[linear-gradient(180deg,#edf2fe_0%,#ffffff_75%)] p-5 lg:col-start-1 lg:row-start-2 ${centred ? "lg:mt-7" : ""}`}
          >
            <p className="text-sm font-semibold uppercase tracking-wider text-pd-accent">{t("invite.phase")}</p>
            <p className="mt-1 text-sm text-pd-ink2">
              {t(`format.${x.format}`)} · {t("home.players", { n: total })}
            </p>
            {venue && (
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-pd-ink">
                <IconPin size={18} className="shrink-0 text-pd-accent" />
                {venue}
              </p>
            )}
            <div className="mt-1">
              <EditableDetails tournament={x} />
              <RulesFold tournament={x} />
            </div>
            <p className="mt-4 text-4xl font-bold tabular-nums tracking-tight">
              {confirmed}
              <span className="text-2xl text-pd-faint">/{total}</span>
            </p>
            <p className="text-sm text-pd-muted">{t("invite.confirmedCount")}</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-pd-sunken">
              <div className="pd-bar h-full rounded-full bg-pd-accent" style={{ width: `${(confirmed / total) * 100}%` }} />
            </div>
            <p className="mt-3 text-sm leading-snug text-pd-ink2">{t("invite.autoDraw")}</p>
          </div>

          <div className="lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:-mb-6">
            <Section title={t("invite.send")} aside={t("invite.sendHint")}>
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
            </Section>
          </div>

          <div className="lg:col-start-1 lg:row-start-3">
            {error && (
              <p role="alert" className="mb-3 rounded-xl bg-pd-danger/10 px-4 py-3 text-pd-danger">
                {error}
              </p>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setPoster(true)}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-pd-accent text-lg font-bold text-white active:brightness-95"
              >
                <IconImage size={22} />
                {t("poster.open")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const left = total - confirmed;
                  if (left === 0 || window.confirm(t("invite.drawNowConfirm", { n: left }))) run({ type: "drawNow", tournamentId: x.id });
                }}
                className="min-h-14 w-full rounded-2xl bg-pd-ink text-lg font-bold text-pd-on-ink active:bg-pd-ink-press disabled:opacity-60"
              >
                {t("invite.drawNow")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(t("t.confirmDelete", { name: x.name }))) {
                    run({ type: "deleteTournament", tournamentId: x.id }, () => router.push("/padel"));
                  }
                }}
                className="min-h-12 w-full rounded-xl border border-pd-danger/30 font-semibold text-pd-danger"
              >
                {t("t.delete")}
              </button>
            </div>
          </div>
        </div>
      </Page>
      {poster && <PosterSheet tournament={x} onClose={() => setPoster(false)} />}
      {editing && <PlayerSheet player={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
