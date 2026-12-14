"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Order, Side } from "./gold";

const COLUMNS =
  "id, side, order_date, order_time, grams, rate_per_10g, party, notes, created_at";

// Postgres numeric can arrive as string; normalise to numbers once, here.
function normalise(row: Record<string, unknown>): Order {
  return {
    ...(row as unknown as Order),
    grams: Number(row.grams),
    rate_per_10g: Number(row.rate_per_10g),
    order_time: String(row.order_time).slice(0, 8),
  };
}

/**
 * Orders for one date (optionally one side), kept live via Supabase Realtime
 * so every staff device updates when anyone adds/edits/deletes.
 */
export function useOrders(date: string, side?: Side) {
  const key = `${date}|${side ?? "all"}`;
  const [result, setResult] = useState<{ key: string; orders: Order[] }>({
    key: "",
    orders: [],
  });
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  // Fetch (re-runs on date/side change and on every reload())
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let q = supabase()
        .from("orders")
        .select(COLUMNS)
        .eq("order_date", date)
        .order("order_time", { ascending: true })
        .order("created_at", { ascending: true });
      if (side) q = q.eq("side", side);
      const { data, error } = await q;
      if (cancelled) return; // a newer request superseded this one
      setError(error ? error.message : null);
      setResult((prev) => ({
        key,
        orders: error
          ? prev.key === key ? prev.orders : []
          : (data ?? []).map(normalise),
      }));
    })();
    return () => {
      cancelled = true;
    };
  }, [date, side, key, tick]);

  // Live updates from other staff + refresh when a phone wakes up
  useEffect(() => {
    const channel = supabase()
      .channel(`orders-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => reload(),
      )
      .subscribe();
    const onVisible = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      supabase().removeChannel(channel);
    };
  }, [reload]);

  // Never show the previous date's orders while the new date loads
  const loading = result.key !== key;
  const orders = loading ? [] : result.orders;
  return { orders, loading, error, reload };
}

export interface OrderInput {
  side: Side;
  order_date: string;
  order_time: string;
  grams: number;
  rate_per_10g: number;
  party: string | null;
  notes: string | null;
}

export async function saveOrder(input: OrderInput, id?: string) {
  const db = supabase().from("orders");
  const { error } = id
    ? await db.update(input).eq("id", id)
    : await db.insert(input);
  if (error) throw new Error(error.message);
}

export async function deleteOrder(id: string) {
  const { error } = await supabase().from("orders").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
