// Core business logic. Pure functions only — no React, no Supabase — so it
// can be unit-tested and reused anywhere.
//
// TIMEZONE RULE: order date/time are stored exactly as staff typed them
// (Postgres `date` + `time`, no timezone). We never turn them into JS `Date`
// objects, so the browser, server, and database timezones can never shift them.
// "Now" (used to pre-fill the form) is always computed in IST explicitly.

export type Side = "customer" | "distributor";

export interface Order {
  id: string;
  side: Side;
  order_date: string; // "YYYY-MM-DD"
  order_time: string; // "HH:MM" or "HH:MM:SS"
  grams: number;
  rate_per_10g: number; // ₹ per 10 grams
  party: string | null;
  notes: string | null;
  created_at: string;
}

export const SIDE_LABEL: Record<Side, string> = {
  customer: "Customer Orders",
  distributor: "Distributor Orders",
};

export const TIMEZONE = "Asia/Kolkata";
export const SLOT_COUNT = 12; // 24h / 2h

/** Current date + time in IST, regardless of device/server timezone. */
export function nowInIST(at: Date = new Date()): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
}

/** Shift a "YYYY-MM-DD" string by n days (pure string/UTC math, no TZ drift). */
export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** 0 = 12–2 AM, 1 = 2–4 AM, … 11 = 10 PM–12 AM. 02:00 exactly → slot 1. */
export function slotOf(time: string): number {
  const h = parseInt(time.slice(0, 2), 10);
  return Math.floor(h / 2);
}

function hourLabel(h: number): string {
  const hh = h % 24;
  const suffix = hh < 12 ? "AM" : "PM";
  const twelve = hh % 12 === 0 ? 12 : hh % 12;
  return `${twelve} ${suffix}`;
}

export function slotLabel(slot: number): string {
  return `${hourLabel(slot * 2)} – ${hourLabel(slot * 2 + 2)}`;
}

/** "14:05:00" → "2:05 PM" */
export function formatTime(time: string): string {
  const h = parseInt(time.slice(0, 2), 10);
  const m = time.slice(3, 5);
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve}:${m} ${h < 12 ? "AM" : "PM"}`;
}

/** "2026-12-12" → "Sat, 12 Dec 2026" (computed in UTC from the string, no drift) */
export function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Total ₹ value of an order: grams × (rate per 10g) ÷ 10 */
export function orderValue(o: Pick<Order, "grams" | "rate_per_10g">): number {
  return (o.grams * o.rate_per_10g) / 10;
}

export interface Stats {
  count: number;
  grams: number;
  value: number;
  /** Weighted average ₹ per 10g = Σ value ÷ Σ grams × 10. null if no orders. */
  avgRate: number | null;
}

export function stats(orders: Pick<Order, "grams" | "rate_per_10g">[]): Stats {
  let grams = 0;
  let value = 0;
  for (const o of orders) {
    grams += o.grams;
    value += orderValue(o);
  }
  return {
    count: orders.length,
    grams,
    value,
    avgRate: grams > 0 ? (value / grams) * 10 : null,
  };
}

export interface SlotRow {
  slot: number;
  label: string;
  customer: Stats;
  distributor: Stats;
  /** Customer avg − distributor avg, ₹ per 10g. null unless both sides traded. */
  marginPer10g: number | null;
  /** Grams sold − grams bought in this slot. +ve = still need to buy. */
  netGrams: number;
  /** Running open position from start of day through end of this slot. */
  runningOpenGrams: number;
}

export function slotBreakdown(orders: Order[]): SlotRow[] {
  const buckets: { customer: Order[]; distributor: Order[] }[] = Array.from(
    { length: SLOT_COUNT },
    () => ({ customer: [], distributor: [] }),
  );
  for (const o of orders) buckets[slotOf(o.order_time)][o.side].push(o);

  let running = 0;
  return buckets.map((b, slot) => {
    const customer = stats(b.customer);
    const distributor = stats(b.distributor);
    const netGrams = customer.grams - distributor.grams;
    running += netGrams;
    return {
      slot,
      label: slotLabel(slot),
      customer,
      distributor,
      marginPer10g:
        customer.avgRate !== null && distributor.avgRate !== null
          ? customer.avgRate - distributor.avgRate
          : null,
      netGrams,
      runningOpenGrams: running,
    };
  });
}

// ---------- formatting ----------

const inr0 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const inr2 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const gramsFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

export const fmtINR = (n: number | null) => (n === null ? "—" : inr0.format(n));
export const fmtRate = (n: number | null) => (n === null ? "—" : inr2.format(n));
export const fmtGrams = (n: number) => `${gramsFmt.format(n)} g`;
export const fmtSignedGrams = (n: number) =>
  `${n > 0 ? "+" : ""}${gramsFmt.format(n)} g`;
export const fmtSignedRate = (n: number | null) =>
  n === null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${inr2.format(Math.abs(n))}`;

// ---------- CSV ----------

export function toCsv(rows: (string | number | null)[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = c === null ? "" : String(c);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n");
}
