"use client";

import { useState, type FormEvent } from "react";
import { fmtINR, nowInIST, orderValue, type Order, type Side } from "@/lib/gold";
import { saveOrder } from "@/lib/useOrders";
import { inputCls, labelCls } from "./ui";

interface Props {
  editing: Order | null;
  onDone: () => void;
}

const blank = (side: Side) => {
  const now = nowInIST();
  return {
    side,
    order_date: now.date,
    order_time: now.time,
    party: "",
    payment_date: "",
    grams: "",
    rate: "",
  };
};

// Parent remounts this with a new `key` when switching to edit,
// so initial state is computed once here — no syncing effect needed.
export default function EntryForm({ editing, onDone }: Props) {
  const [f, setF] = useState(() =>
    editing
      ? {
          side: editing.side,
          order_date: editing.order_date,
          order_time: editing.order_time.slice(0, 5),
          party: editing.party ?? "",
          payment_date: editing.payment_date ?? "",
          grams: String(editing.grams),
          rate: String(editing.rate_per_10g),
        }
      : blank("customer"),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const grams = parseFloat(f.grams);
  const rate = parseFloat(f.rate);
  const valid = grams > 0 && rate > 0 && f.order_date && f.order_time;
  const preview = valid ? orderValue({ grams, rate_per_10g: rate }) : null;
  // Soft check: catches someone typing the total amount instead of rate per 10g
  const rateLooksOff = rate > 0 && (rate < 50000 || rate > 500000);
  const cust = f.side === "customer";

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError(null);
    try {
      await saveOrder(
        {
          side: f.side,
          order_date: f.order_date,
          order_time: f.order_time.length === 5 ? `${f.order_time}:00` : f.order_time,
          payment_date: f.payment_date || null,
          grams,
          rate_per_10g: rate,
          party: f.party.trim() || null,
        },
        editing?.id,
      );
      setF(blank(f.side)); // keep the same side selected for the next entry
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className={`rounded-xl border p-4 ${
        editing ? "border-amber-400 bg-amber-50/60" : "border-stone-200 bg-white"
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="font-semibold text-stone-900">{editing ? "Edit entry" : "New entry"}</h2>
        <div className="flex rounded-lg border border-stone-300 p-0.5 text-sm font-medium">
          {(["customer", "distributor"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setF((p) => ({ ...p, side: s }))}
              className={`rounded-md px-3 py-1.5 ${
                f.side === s
                  ? s === "customer"
                    ? "bg-red-600 text-white"
                    : "bg-emerald-600 text-white"
                  : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              {s === "customer" ? "Customer order (−)" : "Distributor order (+)"}
            </button>
          ))}
        </div>
        {editing && (
          <button type="button" onClick={onDone} className="ml-auto text-sm text-stone-600 underline">
            Cancel edit
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <div>
          <label className={labelCls}>Order date</label>
          <input type="date" required value={f.order_date} onChange={set("order_date")} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Time (IST)</label>
          <div className="flex gap-1.5">
            <input type="time" required value={f.order_time} onChange={set("order_time")} className={inputCls} />
            <button
              type="button"
              onClick={() => {
                const now = nowInIST();
                setF((p) => ({ ...p, order_date: now.date, order_time: now.time }));
              }}
              className="h-11 shrink-0 rounded-lg border border-stone-300 px-2 text-sm text-stone-700 hover:bg-stone-50"
            >
              Now
            </button>
          </div>
        </div>
        <div className="col-span-2 md:col-span-1">
          <label className={labelCls}>{cust ? "Customer" : "Distributor"} name</label>
          <input value={f.party} onChange={set("party")} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>
            Payment date <span className="font-normal text-stone-400">(opt.)</span>
          </label>
          <input type="date" value={f.payment_date} onChange={set("payment_date")} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Grams</label>
          <input
            type="number" inputMode="decimal" step="0.001" min="0.001" required
            placeholder="100" value={f.grams} onChange={set("grams")} className={inputCls}
          />
        </div>
        <div className="col-span-2 md:col-span-1">
          <label className={labelCls}>Rate per 10g (₹)</label>
          <input
            type="number" inputMode="decimal" step="0.01" min="0.01" required
            placeholder="125000" value={f.rate} onChange={set("rate")} className={inputCls}
          />
        </div>
      </div>

      {rateLooksOff && (
        <p className="mt-3 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900">
          ⚠ Check the rate: it should be the price <b>per 10 grams</b>, not the total amount.
        </p>
      )}
      {error && <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="mt-4 flex items-center gap-3">
        <button
          type="submit"
          disabled={!valid || saving}
          className={`h-11 flex-1 rounded-lg px-5 font-semibold text-white disabled:opacity-50 sm:flex-none ${
            cust ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700"
          }`}
        >
          {saving ? "Saving…" : editing ? "Update" : cust ? "Add customer order" : "Add distributor order"}
        </button>
        <div className="text-sm text-stone-600">
          Value: <b className="tabular-nums text-stone-900">{fmtINR(preview)}</b>
        </div>
      </div>
    </form>
  );
}
