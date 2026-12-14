"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { CONFIG_ERROR } from "@/lib/supabase";

const noopSubscribe = () => () => {};

export default function AppShell({ children }: { children: ReactNode }) {
  // false during server render + hydration, true afterwards — so anything that
  // reads the clock ("now" in IST) only runs in the browser: no hydration mismatch.
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);

  if (CONFIG_ERROR) {
    return (
      <div className="m-6 rounded-lg border border-red-300 bg-red-50 p-4 text-red-800">
        {CONFIG_ERROR}
      </div>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2.5 font-semibold text-stone-900">
          <span className="inline-block h-6 w-6 rounded-md bg-gradient-to-br from-amber-300 to-amber-600" />
          Gold Avg Tracker
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-4 pb-10">
        {hydrated ? (
          children
        ) : (
          <div className="py-16 text-center text-stone-500">Loading…</div>
        )}
      </main>
    </>
  );
}
