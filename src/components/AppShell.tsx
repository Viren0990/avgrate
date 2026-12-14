"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { CONFIG_ERROR } from "@/lib/supabase";
import { formatDate, nowInIST, shiftDate } from "@/lib/gold";

// ---------- shared selected date ----------

interface DateCtx {
  date: string;
  setDate: (d: string) => void;
}
const Ctx = createContext<DateCtx | null>(null);

export function useAppDate(): DateCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAppDate must be used inside <AppShell>");
  return c;
}

const NAV = [
  { href: "/", label: "Summary", short: "Summary", icon: "▦" },
  { href: "/customer", label: "Customer Orders", short: "Customer", icon: "↓" },
  { href: "/distributor", label: "Distributor Orders", short: "Distributor", icon: "↑" },
];

const noopSubscribe = () => () => {};

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // false during server render + hydration, true afterwards — so "today"
  // (IST) is only computed in the browser and never causes a hydration mismatch.
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [picked, setDate] = useState<string | null>(null);
  const date = picked ?? (hydrated ? nowInIST().date : null);
  const configError = CONFIG_ERROR;

  if (configError) {
    return (
      <div className="m-6 rounded-lg border border-red-300 bg-red-50 p-4 text-red-800">
        {configError}
      </div>
    );
  }
  if (!date) {
    return (
      <div className="flex flex-1 items-center justify-center text-stone-500">
        Loading…
      </div>
    );
  }

  const today = nowInIST().date;
  return (
    <Ctx.Provider value={{ date, setDate }}>
      {/* Top bar */}
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2 font-semibold text-stone-900">
            <span className="inline-block h-6 w-6 rounded-md bg-gradient-to-br from-amber-300 to-amber-600" />
            <span className="hidden sm:inline">Gold Avg Tracker</span>
          </div>
          <nav className="ml-4 hidden gap-1 md:flex">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  pathname === n.href
                    ? "bg-amber-100 text-amber-900"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Date bar */}
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 pb-2.5">
          <button
            aria-label="Previous day"
            onClick={() => setDate(shiftDate(date, -1))}
            className="h-9 w-9 rounded-md border border-stone-300 text-stone-700 hover:bg-stone-50"
          >
            ‹
          </button>
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="h-9 rounded-md border border-stone-300 px-2 text-base"
          />
          <button
            aria-label="Next day"
            onClick={() => setDate(shiftDate(date, 1))}
            disabled={date >= today}
            className="h-9 w-9 rounded-md border border-stone-300 text-stone-700 hover:bg-stone-50 disabled:opacity-40"
          >
            ›
          </button>
          <span className="hidden text-sm text-stone-600 sm:inline">
            {formatDate(date)}
          </span>
          {date !== today && (
            <button
              onClick={() => setDate(today)}
              className="ml-auto rounded-md bg-stone-900 px-3 py-1.5 text-sm text-white"
            >
              Today
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-24 md:pb-8">
        {children}
      </main>

      {/* Bottom nav on phones */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className={`flex flex-col items-center py-2 text-xs font-medium ${
              pathname === n.href ? "text-amber-700" : "text-stone-500"
            }`}
          >
            <span className="text-lg leading-none">{n.icon}</span>
            {n.short}
          </Link>
        ))}
      </nav>
    </Ctx.Provider>
  );
}
