"use client";

import { useState } from "react";
import { errorText, usePadel } from "../../ui/PadelProvider";
import { Avatar } from "../../ui/Avatar";
import { Sheet } from "../../ui/Sheet";
import { fold } from "../../core/fold.ts";
import { LIMITS, type Tournament } from "../../core/types.ts";

/* Someone drops out: who leaves, who comes in, and what happens to the draw.
   A draw is only thrown away after asking. */

const THEN = ["redraw", "wait", "keep"] as const;

export function ReplaceSheet({ tournament: x, playerId, onClose }: { tournament: Tournament; playerId?: string; onClose: () => void }) {
  const { club, t, act, nameOf } = usePadel();
  const [out, setOut] = useState<string | null>(playerId ?? null);
  const [name, setName] = useState("");
  const [then, setThen] = useState<(typeof THEN)[number]>("redraw");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const drawn = x.status === "active";

  const query = fold(name.trim());
  const free = (club?.players ?? []).filter((p) => !x.playerIds.includes(p.id));
  const shown = free.filter((p) => fold(p.name).includes(query)).sort((a, b) => a.name.localeCompare(b.name));
  const already = !!query && x.playerIds.some((id) => fold(nameOf(id)) === query);
  const picked = free.find((p) => fold(p.name) === query);

  async function save() {
    if (!out || !name.trim() || already) return;
    const names = { out: nameOf(out), in: picked?.name ?? name.trim() };
    if (!window.confirm(t(drawn ? `replace.ask.${then}` : "replace.ask", names))) return;
    setSaving(true);
    setError("");
    const r = await act({ type: "replacePlayer", tournamentId: x.id, playerId: out, name, ...(drawn && { then }) });
    setSaving(false);
    if (r.ok) onClose();
    else setError(errorText(t, r.error));
  }

  const option = (on: boolean) =>
    `rounded-xl border text-left ${on ? "border-pd-accent bg-pd-accent/10 text-pd-accent" : "border-pd-line bg-pd-card text-pd-ink"}`;

  return (
    <Sheet title={t("replace.title")} onClose={onClose} tall>
      <div className="mt-4 space-y-6">
        <div role="radiogroup" aria-label={t("replace.out")}>
          <p className="mb-2 font-semibold">{t("replace.out")}</p>
          <div className="grid grid-cols-2 gap-2">
            {x.playerIds.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={out === id}
                onClick={() => setOut(id)}
                className={`min-h-11 truncate px-3 font-semibold ${option(out === id)}`}
              >
                {nameOf(id)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="replace-in" className="mb-2 block font-semibold">
            {t("replace.in")}
          </label>
          <input
            id="replace-in"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={LIMITS.maxNameLength}
            placeholder={t("replace.placeholder")}
            autoComplete="off"
            className="min-h-12 w-full rounded-xl border border-pd-line bg-pd-card px-4 text-base text-pd-ink placeholder:text-pd-faint focus:border-pd-accent focus:outline-none"
          />
          {shown.length > 0 && !picked && (
            <ul className="mt-2 max-h-56 divide-y divide-pd-line overflow-y-auto rounded-xl border border-pd-line bg-pd-card">
              {shown.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setName(p.name)}
                    className="flex min-h-12 w-full items-center gap-3 px-3 text-left font-semibold active:bg-pd-sunken"
                  >
                    <Avatar name={p.name} photo={p.photo} size={32} />
                    <span className="min-w-0 truncate">{p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {already ? (
            <p role="alert" className="mt-2 text-sm font-semibold text-pd-danger">
              {t("replace.already", { name: name.trim() })}
            </p>
          ) : (
            query && shown.length === 0 && <p className="mt-2 text-sm text-pd-muted">{t("replace.new", { name: name.trim() })}</p>
          )}
        </div>

        {drawn && (
          <div role="radiogroup" aria-label={t("replace.then")}>
            <p className="mb-2 font-semibold">{t("replace.then")}</p>
            <div className="space-y-2">
              {THEN.filter((k) => k !== "wait" || x.invites).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={then === k}
                  onClick={() => setThen(k)}
                  className={`block w-full px-4 py-3 ${option(then === k)}`}
                >
                  <span className="block font-bold">{t(`replace.${k}`)}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-pd-muted">{t(`replace.${k}.hint`)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-pd-danger/10 px-4 py-3 text-sm text-pd-danger">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={save}
          disabled={!out || !name.trim() || already || saving}
          className="min-h-14 w-full rounded-2xl bg-pd-ink text-lg font-bold text-pd-on-ink active:bg-pd-ink-press disabled:bg-pd-sunken disabled:text-pd-muted"
        >
          {saving ? t("players.saving") : t("replace.save")}
        </button>
      </div>
    </Sheet>
  );
}
