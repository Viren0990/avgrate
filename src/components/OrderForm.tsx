"use client";

import { useState, type FormEvent } from "react";
import { fmtINR, nowInIST, orderValue, type Order, type Side } from "@/lib/gold";
import { saveOrder } from "@/lib/useOrders";
import { inputCls, labelCls } from "./ui";

interface Props {
  side: Side;
  date: string; // currently selected date
  editing: Order | null;
  onDone: () => void;
}

const blank = (date: string) => {
  const now = nowInIST();
  return {
    order_date: date,
    // Today → current IST time; past date → leave for staff to fill in
    order_time: date === now.date ? now.time : "",
    grams: "",
    rate: "",
    party: "",
    notes: "",
  };
};

// Parent remounts this with a new `key` when switching to edit / another date,
// so initial state is computed once here — no syncing effect needed.
export default function OrderForm({ side, date, editing, onDone }: Props) {
  const [f, setF] = useState(() =>
    editing
      ? {
          order_date: editing.order_date,
          order_time: editing.order_time.slice(0, 5),
          grams: String(editing.grams),
          rate: String(editing.rate_per_10g),
          party: editing.party ?? "",
          notes: editing.notes ?? "",
        }
      : blank(date),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const grams = parseFloat(f.grams);
  const rate = parseFloat(f.rate);
  const valid = grams > 0 && rate > 0 && f.order_date && f.order_time;
  const preview = valid ? orderValue({ grams, rate_per_10g: rate }) : null;
  // Soft check: catches someone typing the total amount instead of rate per 10g
  const rateLooksOff = rate > 0 && (rate < 50000 || rate > 500000);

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
          side,
          order_date: f.order_date,
          order_time: f.order_time.length === 5 ? `${f.order_time}:00` : f.order_time,
          grams,
          rate_per_10g: rate,
          party: f.party.trim() || null,
          notes: f.notes.trim() || null,
        },
        editing?.id,
      );
      setF(blank(date));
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
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-stone-900">
          {editing ? "Edit order" : "New order"}
        </h2>
        {editing && (
          <button type="button" onClick={onDone} className="text-sm text-stone-600 underline">
            Cancel edit
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label className={labelCls}>Date</label>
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
              className="h-11 shrink-0 rounded-lg border border-stone-300 px-2.5 text-sm text-stone-700 hover:bg-stone-50"
            >
              Now
            </button>
          </div>
        </div>
        <div>
          <label className={labelCls}>Grams</label>
          <input
            type="number" inputMode="decimal" step="0.001" min="0.001" required
            placeholder="100" value={f.grams} onChange={set("grams")} className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Rate per 10g (₹)</label>
          <input
            type="number" inputMode="decimal" step="0.01" min="0.01" required
            placeholder="150000" value={f.rate} onChange={set("rate")} className={inputCls}
          />
        </div>
        <div className="col-span-2">
          <label className={labelCls}>
            {side === "customer" ? "Customer" : "Distributor"} name <span className="font-normal text-stone-400">(optional)</span>
          </label>
          <input value={f.party} onChange={set("party")} className={inputCls} />
        </div>
        <div className="col-span-2">
          <label className={labelCls}>
            Notes <span className="font-normal text-stone-400">(optional)</span>
          </label>
          <input value={f.notes} onChange={set("notes")} className={inputCls} />
        </div>
      </div>

      {rateLooksOff && (
        <p className="mt-3 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900">
          ⚠ Check the rate: it should be the price <b>per 10 grams</b>, not the total amount.
        </p>
      )}
      {error && (
        <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <div className="mt-4 flex items-center gap-3">
        <button
          type="submit"
          disabled={!valid || saving}
          className="h-11 flex-1 rounded-lg bg-amber-600 px-5 font-semibold text-white hover:bg-amber-700 disabled:opacity-50 sm:flex-none"
        >
          {saving ? "Saving…" : editing ? "Update order" : "Add order"}
        </button>
        <div className="text-sm text-stone-600">
          Total value: <b className="tabular-nums text-stone-900">{fmtINR(preview)}</b>
        </div>
      </div>
    </form>
  );
}
