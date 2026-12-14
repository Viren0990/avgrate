"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Order, Side } from "./gold";

const COLUMNS =
  "id, side, order_date, order_time, payment_date, grams, rate_per_10g, party, notes, done, created_at";

// Postgres numeric can arrive as string; normalise to numbers once, here.
function normalise(row: Record<string, unknown>): Order {
  return {
    ...(row as unknown as Order),
    grams: Number(row.grams),
    rate_per_10g: Number(row.rate_per_10g),
    order_time: String(row.order_time).slice(0, 8),
    done: Boolean(row.done),
  };
}

function friendly(message: string): string {
  if (/payment_date|done/.test(message) && /column|schema/i.test(message)) {
    return "The database needs a one-time update: run supabase/002-payment-date-and-done.sql in Supabase → SQL Editor, then reload.";
  }
  return message;
}

/**
 * Every order (both sides), kept live via Supabase Realtime so every staff
 * device updates when anyone adds/edits/deletes/ticks.
 */
export function useAllOrders() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase()
        .from("orders")
        .select(COLUMNS)
        .order("order_date", { ascending: true })
        .order("order_time", { ascending: true })
        .order("created_at", { ascending: true });
      if (cancelled) return; // a newer request superseded this one
      if (error) {
        setError(friendly(error.message));
        setOrders((prev) => prev ?? []);
      } else {
        setError(null);
        setOrders((data ?? []).map(normalise));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tick]);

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

  /** Optimistic local change (e.g. a ticked checkbox) before the server confirms. */
  const patch = useCallback((id: string, changes: Partial<Order>) => {
    setOrders((prev) => prev?.map((o) => (o.id === id ? { ...o, ...changes } : o)) ?? prev);
  }, []);

  return { orders, loading: orders === null, error, reload, patch };
}

export interface OrderInput {
  side: Side;
  order_date: string;
  order_time: string;
  payment_date: string | null;
  grams: number;
  rate_per_10g: number;
  party: string | null;
}

export async function saveOrder(input: OrderInput, id?: string) {
  const db = supabase().from("orders");
  const { error } = id
    ? await db.update(input).eq("id", id)
    : await db.insert(input);
  if (error) throw new Error(friendly(error.message));
}

export async function setDone(id: string, done: boolean) {
  const { error } = await supabase().from("orders").update({ done }).eq("id", id);
  if (error) throw new Error(friendly(error.message));
}

export async function deleteOrder(id: string) {
  const { error } = await supabase().from("orders").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
