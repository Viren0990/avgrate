"use client";

import { useMemo, useState } from "react";
import {
  fmtGrams,
  fmtINR,
  fmtRate,
  fmtSignedGrams,
  fmtSignedRate,
  slotBreakdown,
  stats,
  toCsv,
  type SlotRow,
  type Stats,
} from "@/lib/gold";
import { useOrders } from "@/lib/useOrders";
import { useAppDate } from "./AppShell";
import { StatCard, downloadCsv } from "./ui";

const r2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);
const signColor = (n: number | null) =>
  n === null || n === 0 ? "text-stone-500" : n > 0 ? "text-emerald-700" : "text-red-700";
const openColor = (n: number) =>
  n === 0 ? "text-stone-500" : n > 0 ? "text-orange-700" : "text-sky-700";

export default function SummaryScreen() {
  const { date } = useAppDate();
  const { orders, loading, error } = useOrders(date);
  const [showAll, setShowAll] = useState(false);

  const rows = useMemo(() => slotBreakdown(orders), [orders]);
  const cust = useMemo(() => stats(orders.filter((o) => o.side === "customer")), [orders]);
  const dist = useMemo(() => stats(orders.filter((o) => o.side === "distributor")), [orders]);

  const margin =
    cust.avgRate !== null && dist.avgRate !== null ? cust.avgRate - dist.avgRate : null;
  const matched = Math.min(cust.grams, dist.grams);
  const estProfit = margin !== null ? (margin * matched) / 10 : null;
  const open = cust.grams - dist.grams;

  const visible = showAll
    ? rows
    : rows.filter((r) => r.customer.count || r.distributor.count);

  function exportCsv() {
    const csv = toCsv([
      ["Date", date],
      [],
      [
        "2-hr slot",
        "Cust orders", "Cust grams", "Cust avg /10g", "Cust value",
        "Dist orders", "Dist grams", "Dist avg /10g", "Dist value",
        "Margin /10g", "Net grams", "Open position (running)",
      ],
      ...rows.map((r) => [
        r.label,
        r.customer.count, r.customer.grams, r2(r.customer.avgRate), r2(r.customer.value),
        r.distributor.count, r.distributor.grams, r2(r.distributor.avgRate), r2(r.distributor.value),
        r2(r.marginPer10g), r.netGrams, r.runningOpenGrams,
      ]),
      [
        "Day total",
        cust.count, cust.grams, r2(cust.avgRate), r2(cust.value),
        dist.count, dist.grams, r2(dist.avgRate), r2(dist.value),
        r2(margin), open, open,
      ],
    ]);
    downloadCsv(`summary-${date}.csv`, csv);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-stone-900">2-Hour Summary</h1>
        <button
          onClick={exportCsv}
          disabled={!orders.length}
          className="rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-40"
        >
          Export CSV
        </button>
      </div>

      {/* Day KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Customer avg / 10g"
          value={fmtRate(cust.avgRate)}
          sub={`${fmtGrams(cust.grams)} · ${cust.count} orders`}
          accent
        />
        <StatCard
          label="Distributor avg / 10g"
          value={fmtRate(dist.avgRate)}
          sub={`${fmtGrams(dist.grams)} · ${dist.count} orders`}
          accent
        />
        <StatCard
          label="Margin / 10g"
          value={<span className={signColor(margin)}>{fmtSignedRate(margin)}</span>}
          sub={
            estProfit !== null
              ? `≈ ${fmtINR(estProfit)} on ${fmtGrams(matched)} matched`
              : "needs orders on both sides"
          }
        />
        <StatCard
          label="Open position"
          value={<span className={openColor(open)}>{fmtSignedGrams(open)}</span>}
          sub={
            open > 0
              ? "sold, not yet bought"
              : open < 0
                ? "bought more than sold"
                : "fully covered"
          }
        />
      </div>

      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-stone-800">By 2-hour slot</h2>
        <label className="flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          Show all 12 slots
        </label>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading && !orders.length ? (
        <p className="py-8 text-center text-stone-500">Loading…</p>
      ) : !visible.length ? (
        <p className="py-8 text-center text-stone-500">No orders for this date yet.</p>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-xl border border-stone-200 bg-white md:block">
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-3 py-2" rowSpan={2}>Slot</th>
                  <th className="border-l border-stone-200 px-3 pt-2 text-center" colSpan={3}>Customer</th>
                  <th className="border-l border-stone-200 px-3 pt-2 text-center" colSpan={3}>Distributor</th>
                  <th className="border-l border-stone-200 px-3 py-2 text-right" rowSpan={2}>Margin /10g</th>
                  <th className="px-3 py-2 text-right" rowSpan={2}>Net</th>
                  <th className="px-3 py-2 text-right" rowSpan={2}>Open (running)</th>
                </tr>
                <tr>
                  <th className="border-l border-stone-200 px-3 pb-2 text-right">#</th>
                  <th className="px-3 pb-2 text-right">Grams</th>
                  <th className="px-3 pb-2 text-right">Avg /10g</th>
                  <th className="border-l border-stone-200 px-3 pb-2 text-right">#</th>
                  <th className="px-3 pb-2 text-right">Grams</th>
                  <th className="px-3 pb-2 text-right">Avg /10g</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visible.map((r) => (
                  <tr key={r.slot} className={!r.customer.count && !r.distributor.count ? "text-stone-400" : ""}>
                    <td className="whitespace-nowrap px-3 py-2 font-medium text-stone-800">{r.label}</td>
                    <SideCells s={r.customer} />
                    <SideCells s={r.distributor} />
                    <td className={`border-l border-stone-200 px-3 py-2 text-right font-medium ${signColor(r.marginPer10g)}`}>
                      {fmtSignedRate(r.marginPer10g)}
                    </td>
                    <td className="px-3 py-2 text-right">{fmtSignedGrams(r.netGrams)}</td>
                    <td className={`px-3 py-2 text-right font-medium ${openColor(r.runningOpenGrams)}`}>
                      {fmtSignedGrams(r.runningOpenGrams)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-stone-300 bg-stone-50 font-semibold">
                <tr>
                  <td className="px-3 py-2">Day total</td>
                  <SideCells s={cust} />
                  <SideCells s={dist} />
                  <td className={`border-l border-stone-200 px-3 py-2 text-right ${signColor(margin)}`}>{fmtSignedRate(margin)}</td>
                  <td className="px-3 py-2 text-right">{fmtSignedGrams(open)}</td>
                  <td className={`px-3 py-2 text-right ${openColor(open)}`}>{fmtSignedGrams(open)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Phone cards */}
          <div className="space-y-3 md:hidden">
            {visible.map((r) => (
              <SlotCard key={r.slot} r={r} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function SideCells({ s }: { s: Stats }) {
  return (
    <>
      <td className="border-l border-stone-200 px-3 py-2 text-right">{s.count || "—"}</td>
      <td className="px-3 py-2 text-right">{s.count ? fmtGrams(s.grams) : "—"}</td>
      <td className="px-3 py-2 text-right font-medium text-amber-800">{fmtRate(s.avgRate)}</td>
    </>
  );
}

function SlotCard({ r }: { r: SlotRow }) {
  const side = (title: string, s: Stats) => (
    <div className="rounded-lg bg-stone-50 p-2.5">
      <div className="text-xs font-medium uppercase tracking-wide text-stone-500">{title}</div>
      <div className="mt-0.5 font-semibold tabular-nums text-amber-800">{fmtRate(s.avgRate)}</div>
      <div className="text-xs tabular-nums text-stone-500">
        {s.count ? `${fmtGrams(s.grams)} · ${s.count} ord` : "no orders"}
      </div>
    </div>
  );
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-3">
      <div className="mb-2 font-semibold text-stone-800">{r.label}</div>
      <div className="grid grid-cols-2 gap-2">
        {side("Customer", r.customer)}
        {side("Distributor", r.distributor)}
      </div>
      <div className="mt-2 flex justify-between text-sm tabular-nums">
        <span>
          Margin <b className={signColor(r.marginPer10g)}>{fmtSignedRate(r.marginPer10g)}</b>
        </span>
        <span>
          Open <b className={openColor(r.runningOpenGrams)}>{fmtSignedGrams(r.runningOpenGrams)}</b>
        </span>
      </div>
    </section>
  );
}
