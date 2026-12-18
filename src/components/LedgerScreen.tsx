"use client";

import { useMemo, useState } from "react";
import {
  DONE_LABEL,
  SIDE_LABEL,
  buildRounds,
  fmtGrams,
  fmtRate,
  fmtSignedGrams,
  fmtSignedINR,
  fmtSignedRate,
  formatDate,
  formatTime,
  toCsv,
  type LedgerRow,
  type Order,
  type Round,
} from "@/lib/gold";
import { deleteOrder, setDone, useAllOrders } from "@/lib/useOrders";
import EntryForm from "./EntryForm";
import { UnlockForm, useProfitUnlock } from "./ProfitLock";
import { StatCard, downloadCsv } from "./ui";

const r2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);
const posColor = (n: number) =>
  n === 0 ? "text-stone-500" : n < 0 ? "text-red-700" : "text-emerald-700";
const sideText = (o: Order) => (o.side === "customer" ? "text-red-700" : "text-emerald-700");

export default function LedgerScreen() {
  const { orders, loading, error, reload, patch } = useAllOrders();
  const [editing, setEditing] = useState<Order | null>(null);
  // Margin and round profits are owner-only (password in PROFIT_PASSWORD)
  const profits = useProfitUnlock();

  const rounds = useMemo(() => buildRounds(orders ?? []), [orders]);
  const last = rounds.at(-1);
  const open = last && !last.closed ? last : null;
  const closed = rounds.filter((r) => r.closed).reverse(); // newest first

  async function toggleDone(o: Order) {
    patch(o.id, { done: !o.done }); // tick shows instantly
    try {
      await setDone(o.id, !o.done);
    } catch (e) {
      alert((e as Error).message);
      reload();
    }
  }

  async function remove(o: Order) {
    const what = `${SIDE_LABEL[o.side]} ${o.party ? `(${o.party}) ` : ""}${fmtGrams(o.grams)} @ ${fmtRate(o.rate_per_10g)}`;
    if (!confirm(`Delete ${what}?`)) return;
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
      [
        "Round", "Side", "Order date", "Time", "Name", "Payment date",
        "Grams (+/−)", "Rate per 10g", "Running avg per 10g", "Position", "Delivered / Received",
      ],
    ];
    for (const r of rounds) {
      for (const x of r.rows) {
        const o = x.order;
        rows.push([
          r.number, SIDE_LABEL[o.side], o.order_date, o.order_time.slice(0, 5), o.party,
          o.payment_date, x.signedGrams, o.rate_per_10g, r2(x.sideAvg), x.position,
          o.done ? "Yes" : "No",
        ]);
      }
    }
    downloadCsv(`gold-flow-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
  }

  const rowProps = {
    onEdit: (o: Order) => {
      setEditing(o);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    onDelete: remove,
    onToggle: toggleDone,
    editingId: editing?.id,
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-stone-900">Gold flow</h1>
        <button
          onClick={exportCsv}
          disabled={!orders?.length}
          className="rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-40"
        >
          Export CSV
        </button>
      </div>

      {/* Current round at a glance */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Position"
          value={<span className={posColor(open?.position ?? 0)}>{fmtSignedGrams(open?.position ?? 0)}</span>}
          sub={
            !open
              ? "balanced: next order starts a new round"
              : open.position < 0
                ? `need to buy ${fmtGrams(-open.position)}`
                : "bought more than sold"
          }
          accent
        />
        <StatCard
          label="Customer avg / 10g"
          value={fmtRate(open?.customer.avgRate ?? null)}
          sub={open ? `${fmtGrams(open.customer.grams)} this round` : "—"}
        />
        <StatCard
          label="Distributor avg / 10g"
          value={fmtRate(open?.distributor.avgRate ?? null)}
          sub={open ? `${fmtGrams(open.distributor.grams)} this round` : "—"}
        />
        {profits.unlocked ? (
          <StatCard
            label="Margin / 10g"
            value={
              <span className={posColor(open?.marginPer10g ?? 0)}>
                {fmtSignedRate(open?.marginPer10g ?? null)}
              </span>
            }
            sub={
              <button type="button" onClick={profits.lock} className="underline">
                Hide profits
              </button>
            }
          />
        ) : (
          <UnlockForm onUnlock={profits.unlock} />
        )}
      </div>

      <EntryForm
        key={editing ? `edit-${editing.id}` : "new"}
        editing={editing}
        onDone={() => {
          setEditing(null);
          reload();
        }}
      />

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {loading ? (
        <p className="py-8 text-center text-stone-500">Loading…</p>
      ) : !rounds.length ? (
        <p className="py-8 text-center text-stone-500">No entries yet. Add the first order above.</p>
      ) : (
        <div className="space-y-4">
          {open ? (
            <RoundBlock round={open} {...rowProps} />
          ) : (
            <p className="rounded-xl border border-dashed border-stone-300 bg-white px-4 py-3 text-sm text-stone-600">
              Everything is balanced. The next order starts round {rounds.length + 1}, and averages start fresh.
            </p>
          )}

          {closed.length > 0 && (
            <div className="space-y-2">
              <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-stone-500">
                Closed rounds
              </h2>
              {closed.map((r) => (
                <details key={r.number} className="group rounded-xl border border-stone-200 bg-white">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                    <span className="font-semibold text-stone-800">
                      <span className="mr-1 inline-block transition group-open:rotate-90">›</span>
                      Round {r.number}
                    </span>
                    <span className="text-stone-500">
                      {formatDate(r.rows[0].order.order_date)}
                      {r.rows.at(-1)!.order.order_date !== r.rows[0].order.order_date &&
                        ` – ${formatDate(r.rows.at(-1)!.order.order_date)}`}
                    </span>
                    <span className="tabular-nums">{fmtGrams(r.customer.grams)}</span>
                    <span className="tabular-nums text-stone-600">
                      cust {fmtRate(r.customer.avgRate)} · dist {fmtRate(r.distributor.avgRate)}
                    </span>
                    {profits.unlocked && (
                      <span className={`ml-auto font-semibold tabular-nums ${posColor(r.profit ?? 0)}`}>
                        {fmtSignedINR(r.profit)}
                      </span>
                    )}
                  </summary>
                  <div className="border-t border-stone-100">
                    <RoundBlock round={r} {...rowProps} bare />
                  </div>
                </details>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- one round: table on laptops, cards on phones ----------

interface RowHandlers {
  onEdit: (o: Order) => void;
  onDelete: (o: Order) => void;
  onToggle: (o: Order) => void;
  editingId?: string;
}

function RoundBlock({ round, bare, ...h }: { round: Round; bare?: boolean } & RowHandlers) {
  return (
    <section className={bare ? "" : "overflow-hidden rounded-xl border border-stone-200 bg-white"}>
      {!bare && (
        <header className="flex flex-wrap items-baseline justify-between gap-2 bg-stone-50 px-4 py-2.5">
          <span className="font-semibold text-stone-800">Round {round.number} (open)</span>
          <span className="text-xs text-stone-500">
            Customer = minus, distributor = plus. Averages reset when position returns to 0.
          </span>
        </header>
      )}

      {/* Laptop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm tabular-nums">
          <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
            <tr className="border-b border-stone-100">
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Order date</th>
              <th className="px-3 py-2">Payment date</th>
              <th className="px-3 py-2 text-right">Grams</th>
              <th className="px-3 py-2 text-right">Rate /10g</th>
              <th className="px-3 py-2 text-right">Avg /10g</th>
              <th className="px-3 py-2 text-right">Position</th>
              <th className="px-3 py-2">Delivered / Received</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {round.rows.map((x) => (
              <TableRow key={x.order.id} x={x} {...h} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone cards */}
      <ul className="divide-y divide-stone-100 md:hidden">
        {round.rows.map((x) => (
          <CardRow key={x.order.id} x={x} {...h} />
        ))}
      </ul>
    </section>
  );
}

function SideBadge({ o }: { o: Order }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-xs font-medium ${
        o.side === "customer" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"
      }`}
    >
      {SIDE_LABEL[o.side]}
    </span>
  );
}

function DoneBox({ o, onToggle }: { o: Order; onToggle: (o: Order) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-stone-700">
      <input
        type="checkbox"
        checked={o.done}
        onChange={() => onToggle(o)}
        className="h-4 w-4 accent-amber-600"
      />
      {DONE_LABEL[o.side]}
    </label>
  );
}

function TableRow({ x, onEdit, onDelete, onToggle, editingId }: { x: LedgerRow } & RowHandlers) {
  const o = x.order;
  return (
    <tr className={editingId === o.id ? "bg-amber-50" : ""}>
      <td className="whitespace-nowrap px-3 py-2 text-stone-600">{formatTime(o.order_time)}</td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-2">
          <SideBadge o={o} />
          <span className="text-stone-900">{o.party ?? <span className="text-stone-400">—</span>}</span>
        </div>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-stone-600">{formatDate(o.order_date)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-stone-600">{formatDate(o.payment_date)}</td>
      <td className={`whitespace-nowrap px-3 py-2 text-right font-semibold ${sideText(o)}`}>
        {fmtSignedGrams(x.signedGrams)}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right">{fmtRate(o.rate_per_10g)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right font-medium text-amber-800">{fmtRate(x.sideAvg)}</td>
      <td className={`whitespace-nowrap px-3 py-2 text-right font-medium ${posColor(x.position)}`}>
        {fmtSignedGrams(x.position)}
      </td>
      <td className="px-3 py-2">
        <DoneBox o={o} onToggle={onToggle} />
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right">
        <button onClick={() => onEdit(o)} className="rounded px-2 py-1 text-stone-600 hover:bg-stone-100">
          Edit
        </button>
        <button onClick={() => onDelete(o)} className="rounded px-2 py-1 text-red-600 hover:bg-red-50">
          Delete
        </button>
      </td>
    </tr>
  );
}

function CardRow({ x, onEdit, onDelete, onToggle, editingId }: { x: LedgerRow } & RowHandlers) {
  const o = x.order;
  return (
    <li className={`space-y-1.5 px-4 py-3 text-sm tabular-nums ${editingId === o.id ? "bg-amber-50" : ""}`}>
      <div className="flex items-center gap-2">
        <SideBadge o={o} />
        <span className="min-w-0 flex-1 truncate font-medium text-stone-900">{o.party ?? "—"}</span>
        <span className={`font-semibold ${sideText(o)}`}>{fmtSignedGrams(x.signedGrams)}</span>
      </div>
      <div className="flex justify-between text-xs text-stone-500">
        <span>
          {formatDate(o.order_date)} · {formatTime(o.order_time)}
          {o.payment_date && ` · paid ${formatDate(o.payment_date)}`}
        </span>
        <span className="text-stone-700">@ {fmtRate(o.rate_per_10g)}</span>
      </div>
      <div className="flex justify-between text-xs">
        <span>
          Avg <b className="text-amber-800">{fmtRate(x.sideAvg)}</b>
        </span>
        <span>
          Position <b className={posColor(x.position)}>{fmtSignedGrams(x.position)}</b>
        </span>
      </div>
      <div className="flex items-center justify-between pt-0.5">
        <DoneBox o={o} onToggle={onToggle} />
        <div>
          <button onClick={() => onEdit(o)} className="rounded px-2 py-1 text-stone-600 hover:bg-stone-100">
            Edit
          </button>
          <button onClick={() => onDelete(o)} className="rounded px-2 py-1 text-red-600 hover:bg-red-50">
            Delete
          </button>
        </div>
      </div>
    </li>
  );
}
