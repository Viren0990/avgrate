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
  payment_date: string | null; // "YYYY-MM-DD"
  grams: number;
  rate_per_10g: number; // ₹ per 10 grams
  party: string | null;
  notes: string | null;
  /** Customer order: gold delivered. Distributor order: gold received. */
  done: boolean;
  created_at: string;
}

export const SIDE_LABEL: Record<Side, string> = {
  customer: "Customer",
  distributor: "Distributor",
};
export const DONE_LABEL: Record<Side, string> = {
  customer: "Delivered",
  distributor: "Received",
};

export const TIMEZONE = "Asia/Kolkata";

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

/** "14:05:00" → "2:05 PM" */
export function formatTime(time: string): string {
  const h = parseInt(time.slice(0, 2), 10);
  const m = time.slice(3, 5);
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve}:${m} ${h < 12 ? "AM" : "PM"}`;
}

/** "2026-12-12" → "12 Dec 2026" (computed in UTC from the string, no drift) */
export function formatDate(date: string | null): string {
  if (!date) return "—";
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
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
    grams: round3(grams),
    value,
    avgRate: grams > 0 ? (value / grams) * 10 : null,
  };
}

/** Grams to 3 decimals, so 0.1 + 0.2 − 0.3 is exactly 0 and closes a round. */
const round3 = (n: number) => Math.round(n * 1000) / 1000;

// ---------- ledger: one flow of everything that came in and went out ----------

export interface LedgerRow {
  order: Order;
  /** Customer order = −grams (we owe gold), distributor order = +grams (we bought it). */
  signedGrams: number;
  /** Running position after this order. −ve = still need to buy. 0 = round closed. */
  position: number;
  /** Weighted avg rate of this row's side, from the start of its round up to this row. */
  sideAvg: number | null;
}

export interface Round {
  /** 1 = first round ever */
  number: number;
  rows: LedgerRow[];
  /** True once the position came back to exactly 0 */
  closed: boolean;
  customer: Stats;
  distributor: Stats;
  /** Customer avg − distributor avg, ₹ per 10g */
  marginPer10g: number | null;
  /** Position at the end of this round (0 when closed) */
  position: number;
  /** Customer value − distributor value. Only meaningful for a closed round. */
  profit: number | null;
}

/** Oldest first: order date, then time, then the order it was typed in. */
export function sortChronological(orders: Order[]): Order[] {
  return [...orders].sort(
    (a, b) =>
      a.order_date.localeCompare(b.order_date) ||
      a.order_time.localeCompare(b.order_time) ||
      a.created_at.localeCompare(b.created_at),
  );
}

/**
 * Splits the flow into rounds. A round starts with the first order after the
 * position is 0 and ends when it is back to exactly 0 — e.g. 300 g sold to
 * customers, 300 g bought from the distributor. Averages restart each round.
 */
export function buildRounds(orders: Order[]): Round[] {
  const rounds: Round[] = [];
  let current: LedgerRow[] = [];
  let position = 0;

  const finish = (closed: boolean) => {
    const cust = current.filter((r) => r.order.side === "customer").map((r) => r.order);
    const dist = current.filter((r) => r.order.side === "distributor").map((r) => r.order);
    const customer = stats(cust);
    const distributor = stats(dist);
    rounds.push({
      number: rounds.length + 1,
      rows: current,
      closed,
      customer,
      distributor,
      marginPer10g:
        customer.avgRate !== null && distributor.avgRate !== null
          ? customer.avgRate - distributor.avgRate
          : null,
      position,
      profit: closed ? customer.value - distributor.value : null,
    });
    current = [];
  };

  const running = { customer: { g: 0, v: 0 }, distributor: { g: 0, v: 0 } };
  for (const order of sortChronological(orders)) {
    if (current.length === 0) {
      running.customer = { g: 0, v: 0 };
      running.distributor = { g: 0, v: 0 };
    }
    const signedGrams = order.side === "customer" ? -order.grams : order.grams;
    position = round3(position + signedGrams);
    const r = running[order.side];
    r.g += order.grams;
    r.v += orderValue(order);
    current.push({
      order,
      signedGrams,
      position,
      sideAvg: r.g > 0 ? (r.v / r.g) * 10 : null,
    });
    if (position === 0) finish(true);
  }
  if (current.length) finish(false);
  return rounds;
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
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${gramsFmt.format(Math.abs(n))} g`;
export const fmtSignedRate = (n: number | null) =>
  n === null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${inr2.format(Math.abs(n))}`;
export const fmtSignedINR = (n: number | null) =>
  n === null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${inr0.format(Math.abs(n))}`;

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
