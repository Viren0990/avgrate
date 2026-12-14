"use client";

import { useMemo, useState } from "react";
import {
  SIDE_LABEL,
  fmtGrams,
  fmtINR,
  fmtRate,
  formatTime,
  orderValue,
  slotLabel,
  slotOf,
  stats,
  toCsv,
  type Order,
  type Side,
} from "@/lib/gold";
import { deleteOrder, useOrders } from "@/lib/useOrders";
import { useAppDate } from "./AppShell";
import OrderForm from "./OrderForm";
import { StatCard, downloadCsv } from "./ui";

export default function OrdersScreen({ side }: { side: Side }) {
  const { date } = useAppDate();
  const { orders, loading, error, reload } = useOrders(date, side);
  const [editing, setEditing] = useState<Order | null>(null);

  const day = useMemo(() => stats(orders), [orders]);

  // Group by 2-hour slot, latest slot first
  const groups = useMemo(() => {
    const m = new Map<number, Order[]>();
    for (const o of orders) {
      const s = slotOf(o.order_time);
      m.set(s, [...(m.get(s) ?? []), o]);
    }
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
  }, [orders]);

  async function remove(o: Order) {
    if (!confirm(`Delete ${fmtGrams(o.grams)} @ ${fmtRate(o.rate_per_10g)} at ${formatTime(o.order_time)}?`)) return;
    try {
      await deleteOrder(o.id);
      if (editing?.id === o.id) setEditing(null);
      reload();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  function exportCsv() {
    const rows: (string | number | null)[][] = [
      ["Date", "Time", "2-hr slot", "Grams", "Rate per 10g", "Value", "Name", "Notes"],
      ...orders.map((o) => [
        o.order_date, o.order_time.slice(0, 5), slotLabel(slotOf(o.order_time)),
        o.grams, o.rate_per_10g, Math.round(orderValue(o) * 100) / 100, o.party, o.notes,
      ]),
      [],
      ["Day total", "", "", day.grams, day.avgRate ? Math.round(day.avgRate * 100) / 100 : null, Math.round(day.value * 100) / 100],
    ];
    downloadCsv(`${side}-orders-${date}.csv`, toCsv(rows));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-stone-900">{SIDE_LABEL[side]}</h1>
        <button
          onClick={exportCsv}
          disabled={!orders.length}
          className="rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-40"
        >
          Export CSV
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Avg rate / 10g" value={fmtRate(day.avgRate)} sub="weighted by grams" accent />
        <StatCard label="Total grams" value={fmtGrams(day.grams)} />
        <StatCard label="Total value" value={fmtINR(day.value)} />
        <StatCard label="Orders" value={day.count} />
      </div>

      <OrderForm
        key={editing ? `edit-${editing.id}` : `new-${date}`}
        side={side}
        date={date}
        editing={editing}
        onDone={() => {
          setEditing(null);
          reload();
        }}
      />

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading && !orders.length ? (
        <p className="py-8 text-center text-stone-500">Loading…</p>
      ) : !orders.length ? (
        <p className="py-8 text-center text-stone-500">No orders for this date yet.</p>
      ) : (
        <div className="space-y-4">
          {groups.map(([slot, list]) => {
            const s = stats(list);
            return (
              <section key={slot} className="overflow-hidden rounded-xl border border-stone-200 bg-white">
                <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 bg-stone-50 px-4 py-2.5">
                  <span className="font-semibold text-stone-800">{slotLabel(slot)}</span>
                  <span className="text-sm text-stone-600">
                    {s.count} order{s.count > 1 ? "s" : ""} · {fmtGrams(s.grams)} · avg{" "}
                    <b className="tabular-nums text-amber-800">{fmtRate(s.avgRate)}</b>/10g
                  </span>
                </header>
                <ul className="divide-y divide-stone-100">
                  {list.map((o) => (
                    <li
                      key={o.id}
                      className={`flex items-center gap-3 px-4 py-2.5 ${editing?.id === o.id ? "bg-amber-50" : ""}`}
                    >
                      <span className="w-16 shrink-0 text-sm tabular-nums text-stone-500">
                        {formatTime(o.order_time)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="tabular-nums text-stone-900">
                          <b>{fmtGrams(o.grams)}</b> @ {fmtRate(o.rate_per_10g)}
                          <span className="text-stone-500">/10g</span>
                        </div>
                        <div className="truncate text-xs text-stone-500">
                          {fmtINR(orderValue(o))}
                          {o.party && ` · ${o.party}`}
                          {o.notes && ` · ${o.notes}`}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setEditing(o);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="rounded px-2 py-1 text-sm text-stone-600 hover:bg-stone-100"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => remove(o)}
                        className="rounded px-2 py-1 text-sm text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
