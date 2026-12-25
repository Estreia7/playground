"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { errorText, usePadel } from "../../ui/PadelProvider";
import { Page, Section, TopBar } from "../../ui/parts";
import { IconImage, IconPin } from "../../ui/art";
import { EditableDetails } from "../../ui/EditTournament";
import { PairsBar } from "./PairsBar";
import { InviteList } from "./InviteList";
import { ReplaceSheet } from "./ReplaceSheet";
import { PosterSheet } from "../../share/PosterSheet";
import { PlayerSheet } from "../../players/PlayersView";
import { RulesFold } from "../../ui/Rules";
import { drawsItself, isPairFormat, venueName, type Player, type Tournament } from "../../core/types.ts";

/* A tournament waiting for its players. Each one has a personal link; the
   organiser sends it from here (WhatsApp or email, whichever the player has,
   or by copying it), watches the confirmations come in, and can mark someone
   who said yes in person. The draw happens by itself on the last yes, or now,
   if the organiser won't wait. With fixed pairs it waits for the organiser,
   who may want to settle the pairs once everyone is in. */

export function PendingView({ tournament: x }: { tournament: Tournament }) {
  const { t, act } = usePadel();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [poster, setPoster] = useState(false);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [editing, setEditing] = useState<Player | null>(null);

  // Arriving from the long "new tournament" form can leave the page part-way down.
  // (Braces matter: newer browsers return a promise from scrollTo.)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const invites = x.invites ?? {};
  const confirmed = x.playerIds.filter((id) => invites[id]?.acceptedAt).length;
  const total = x.playerIds.length;
  const auto = drawsItself(x);
  const venue = venueName(x.venue);
  // On desktop the short left column is centred against the invites. A long list
  // would push it off the screen, so there it stays at the top.
  const centred = total <= 6;
  async function run(action: Parameters<typeof act>[0], after?: () => void) {
    setBusy(true);
    setError("");
    const r = await act(action);
    setBusy(false);
    if (r.ok) after?.();
    else setError(errorText(t, r.error));
  }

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
            <p className="mt-3 text-sm leading-snug text-pd-ink2">
              {t(auto ? "invite.autoDraw" : confirmed === total ? "invite.readyDraw" : "invite.ownDraw")}
            </p>
            {isPairFormat(x.format) && confirmed < total && (
              <button
                type="button"
                role="switch"
                aria-checked={auto}
                disabled={busy}
                onClick={() => run({ type: "setAutoDraw", tournamentId: x.id, on: !auto })}
                className="mt-3 flex min-h-11 w-full items-center justify-between gap-3 border-t border-pd-line pt-3 text-left text-sm font-semibold"
              >
                {t("invite.autoSwitch")}
                <span
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${auto ? "bg-pd-accent" : "bg-pd-line-strong"}`}
                  aria-hidden
                >
                  <span
                    className={`absolute left-0 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${auto ? "translate-x-[1.375rem]" : "translate-x-0.5"}`}
                  />
                </span>
              </button>
            )}
          </div>

          <div className="lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:-mb-6">
            <Section title={t("invite.send")} aside={t("invite.sendHint")}>
              <PairsBar tournament={x} className="mb-3" />
              <InviteList tournament={x} onEdit={setEditing} onReplace={setReplacing} />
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
                {t(isPairFormat(x.format) ? "invite.drawGames" : "invite.drawNow")}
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
      {replacing && <ReplaceSheet tournament={x} playerId={replacing} onClose={() => setReplacing(null)} />}
      {editing && <PlayerSheet player={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
