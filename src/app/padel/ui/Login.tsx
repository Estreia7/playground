"use client";

import { useEffect, useState } from "react";
import { usePadel } from "./PadelProvider";
import { LogoTile } from "./art";
import { LangToggle } from "./parts";

/* The organiser's door. Players never see it: their invite links and the live
   screen open without it. */

export function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const { t } = usePadel();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    fetch("/api/padel/session", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ signedIn: boolean; configured: boolean }>)
      .then((s) => {
        setConfigured(s.configured);
        if (s.signedIn) onSignedIn();
      })
      .catch(() => undefined);
  }, [onSignedIn]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/padel/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        onSignedIn();
        return;
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setError(t(json.error === "notConfigured" ? "login.notConfigured" : "login.wrong"));
    } catch {
      setError(t("err.network"));
    }
    setBusy(false);
  }

  return (
    <main className="relative mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 pb-16">
      <div className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))]">
        <LangToggle />
      </div>
      <LogoTile size={64} float />
      <h1 className="mt-6 text-3xl font-bold tracking-tight">{t("appName")}</h1>
      <p className="mt-1 text-pd-muted">{t("login.hint")}</p>

      {configured ? (
        <form onSubmit={submit} className="mt-8 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-pd-ink2">{t("login.password")}</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              autoFocus
              className="min-h-12 w-full rounded-xl border border-pd-line bg-pd-card px-4 text-base focus:border-pd-accent focus:outline-none"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-pd-danger">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={!password || busy}
            className="min-h-12 w-full rounded-xl bg-pd-ink text-base font-bold text-pd-on-ink active:bg-pd-ink-press disabled:bg-pd-sunken disabled:text-pd-muted"
          >
            {busy ? t("login.busy") : t("login.enter")}
          </button>
        </form>
      ) : (
        <p role="alert" className="mt-8 rounded-xl bg-pd-warn/10 px-4 py-3 text-sm text-pd-warn">
          {t("login.notConfigured")}
        </p>
      )}
    </main>
  );
}
