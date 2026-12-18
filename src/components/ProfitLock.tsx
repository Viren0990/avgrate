"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

/** Whether this device may see profit figures (checked by the server). */
export function useProfitUnlock() {
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/unlock", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { unlocked?: boolean }) => {
        if (!cancelled) setUnlocked(Boolean(d.unlocked));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const unlock = useCallback(async (password: string) => {
    const r = await fetch("/api/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const d = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok) throw new Error(d.error ?? "Could not unlock.");
    setUnlocked(true);
  }, []);

  const lock = useCallback(async () => {
    setUnlocked(false);
    await fetch("/api/unlock", { method: "DELETE" }).catch(() => {});
  }, []);

  return { unlocked, unlock, lock };
}

/** Shown where profit figures would be, while they are hidden. */
export function UnlockForm({ onUnlock }: { onUnlock: (password: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onUnlock(password);
      setPassword("");
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Unlock"
        className="h-full min-h-[5.25rem] w-full rounded-xl border border-dashed border-stone-300 bg-white p-3 text-stone-300 hover:text-stone-500"
      >
        🔒
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-stone-300 bg-white p-3">
      <div className="flex gap-1.5">
        <input
          type="password"
          autoFocus
          autoComplete="off"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-10 min-w-0 flex-1 rounded-lg border border-stone-300 px-2 text-base focus:border-amber-500 focus:outline-none"
        />
        <button
          disabled={busy || !password}
          className="h-10 rounded-lg bg-stone-900 px-3 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? "…" : "Open"}
        </button>
      </div>
      <div className="mt-1 flex justify-between text-xs">
        <span className="text-red-600">{error}</span>
        <button type="button" onClick={() => setOpen(false)} className="text-stone-500 underline">
          Cancel
        </button>
      </div>
    </form>
  );
}
