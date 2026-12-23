"use client";

import { useState } from "react";
import { errorText, usePadel } from "./PadelProvider";
import { Sheet } from "./Sheet";
import { FormatHelp } from "./FormatHelp";
import { GroupFields } from "./GroupFields";
import { FORMAT_FAMILIES, formatProblem } from "./formats.ts";
import { groupPlan, type GroupChoice } from "../core/groups.ts";
import { plannedKoSize } from "../core/rules.ts";
import { isPairFormat, type Format, type Placement, type Tournament } from "../core/types.ts";

/* Another format for a tournament without results. Whatever was drawn is
   thrown away, so it says so and always asks before doing it. */

export function FormatSheet({ tournament: x, onClose }: { tournament: Tournament; onClose: () => void }) {
  const { t, act, nameOf } = usePadel();
  const [format, setFormat] = useState<Format | null>(null);
  // Groups can be set up another way without leaving the format.
  const [groups, setGroups] = useState<GroupChoice>(
    x.format === "groups" ? { groups: x.groupCount ?? x.groups?.length, first: plannedKoSize(x), games: x.groupGames } : {},
  );
  const [placement, setPlacement] = useState<Placement>(x.format === "groups" ? (x.placement ?? "none") : "third");
  const [order, setOrder] = useState(x.playerIds);
  const [held, setHeld] = useState<number | null>(null);
  const [reconfirm, setReconfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const n = x.playerIds.length;
  const drawn = x.status !== "pending";
  // Somebody has confirmed, so there is something to ask again.
  const canReask = Object.values(x.invites ?? {}).some((i) => i.acceptedAt) || (drawn && !!x.invites);
  const plan = format === "groups" ? groupPlan(n / 2, groups) : null;
  const same = format === x.format;
  const problem = (f: Format) => {
    const why = formatProblem(f, n);
    return why ? t(why) : "";
  };

  function shuffle() {
    const out = order.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    setOrder(out);
    setHeld(null);
  }

  function tap(i: number) {
    if (held === null) return setHeld(i);
    const out = order.slice();
    [out[held], out[i]] = [out[i], out[held]];
    setOrder(out);
    setHeld(null);
  }

  async function save() {
    if (!format) return;
    const names = { from: t(`format.${x.format}`), to: t(`format.${format}`) };
    const how = canReask && reconfirm ? "askAgain" : drawn ? "askDraw" : "askWait";
    if (!window.confirm(same ? t(`groups.${how}`) : t(`format.${how}`, names))) return;
    setSaving(true);
    setError("");
    const r = await act({
      type: "changeFormat",
      tournamentId: x.id,
      format,
      ...(isPairFormat(format) && { order }),
      ...(plan && { ...plan.shape, groupGames: plan.games, placement }),
      ...(canReask && reconfirm && { reconfirm }),
    });
    setSaving(false);
    if (r.ok) onClose();
    else setError(errorText(t, r.error));
  }

  return (
    <Sheet title={t("format.change")} onClose={onClose} tall>
      <p className="text-sm leading-snug text-pd-muted">{t(drawn ? "format.redraw" : "format.noDraw")}</p>

      <div role="radiogroup" aria-label={t("new.format")}>
        {FORMAT_FAMILIES.map((family) => (
          <div key={family.title} className="mt-5 space-y-2">
            <p className="font-bold">{t(family.title)}</p>
            {family.formats.map((f) => {
              const now = f === x.format;
              const why = now ? t("format.current") : problem(f);
              const off = !!why && !(now && f === "groups");
              const on = format === f;
              return (
                <div key={f} className="relative">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={off}
                    onClick={() => setFormat(f)}
                    className={`block w-full rounded-2xl border p-4 pr-16 text-left disabled:bg-pd-sunken ${on ? "border-pd-accent bg-pd-accent/10" : "border-pd-line bg-pd-card"}`}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={`font-bold ${on ? "text-pd-accent" : off ? "text-pd-muted" : ""}`}>{t(`format.${f}`)}</span>
                      {why && <span className="max-w-[55%] text-right text-sm font-semibold text-pd-muted">{why}</span>}
                    </span>
                    <span className="mt-0.5 block text-sm leading-snug text-pd-muted">{t(`format.${f}.desc`)}</span>
                  </button>
                  <FormatHelp format={f} title={t(`format.${f}`)} />
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {plan && (
        <div className="mt-5">
          <GroupFields pairs={n / 2} choice={groups} onChoice={setGroups} placement={placement} onPlacement={setPlacement} />
        </div>
      )}

      {format && isPairFormat(format) && (
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-sm leading-snug text-pd-muted">{t("format.swap")}</p>
            <button
              type="button"
              onClick={shuffle}
              className="min-h-11 shrink-0 rounded-xl bg-pd-sunken px-3 text-sm font-semibold active:bg-pd-line-strong"
            >
              {t("new.shuffleTeams")}
            </button>
          </div>
          <ol className="space-y-2">
            {Array.from({ length: n / 2 }, (_, p) => (
              <li key={p} className="grid grid-cols-2 gap-2" aria-label={t("new.team", { n: p + 1 })}>
                {[p * 2, p * 2 + 1].map((i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={held === i}
                    onClick={() => tap(i)}
                    className={`min-h-12 truncate rounded-xl border px-3 text-left font-semibold ${held === i ? "border-pd-accent bg-pd-accent/10 text-pd-accent" : "border-pd-line bg-pd-card"}`}
                  >
                    {nameOf(order[i])}
                  </button>
                ))}
              </li>
            ))}
          </ol>
        </div>
      )}

      {canReask && (
        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-pd-line bg-pd-card p-4">
          <input
            type="checkbox"
            checked={reconfirm}
            onChange={(e) => setReconfirm(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-pd-accent"
          />
          <span>
            <span className="block font-bold leading-snug">{t("format.reconfirm")}</span>
            <span className="mt-0.5 block text-sm leading-snug text-pd-muted">{t(reconfirm ? "format.reconfirmOn" : "format.reconfirmOff")}</span>
          </span>
        </label>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-pd-danger/10 px-4 py-3 text-sm text-pd-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={save}
        disabled={!format || saving}
        className="mt-5 min-h-14 w-full rounded-2xl bg-pd-ink text-lg font-bold text-pd-on-ink active:bg-pd-ink-press disabled:bg-pd-sunken disabled:text-pd-muted"
      >
        {saving ? t("players.saving") : same ? t("groups.save") : format ? t("format.save", { format: t(`format.${format}`) }) : t("format.pick")}
      </button>
    </Sheet>
  );
}
