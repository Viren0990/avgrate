// Run with: npm test   (uses Node's built-in test runner + type stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  nowInIST,
  orderValue,
  shiftDate,
  slotBreakdown,
  slotLabel,
  slotOf,
  stats,
  type Order,
} from "../src/lib/gold.ts";

const mk = (
  side: Order["side"],
  time: string,
  grams: number,
  rate: number,
): Order => ({
  id: Math.random().toString(),
  side,
  order_date: "2026-12-12",
  order_time: time,
  grams,
  rate_per_10g: rate,
  party: null,
  notes: null,
  created_at: "",
});

test("order value = grams × rate per 10g ÷ 10", () => {
  assert.equal(orderValue({ grams: 100, rate_per_10g: 150000 }), 1500000);
  assert.equal(orderValue({ grams: 10, rate_per_10g: 160000 }), 160000);
});

test("weighted average rate, not simple average", () => {
  // 100g @ 1,50,000 and 50g @ 1,60,000 per 10g
  // value = 15,00,000 + 8,00,000 = 23,00,000 over 150g → 1,53,333.33 per 10g
  const s = stats([
    { grams: 100, rate_per_10g: 150000 },
    { grams: 50, rate_per_10g: 160000 },
  ]);
  assert.equal(s.count, 2);
  assert.equal(s.grams, 150);
  assert.equal(s.value, 2300000);
  assert.ok(Math.abs(s.avgRate! - 153333.3333) < 0.01);
});

test("empty stats → null average", () => {
  assert.equal(stats([]).avgRate, null);
});

test("2-hour slots and boundaries", () => {
  assert.equal(slotOf("00:00:00"), 0);
  assert.equal(slotOf("01:59:00"), 0);
  assert.equal(slotOf("02:00:00"), 1); // exactly 2:00 → 2–4 AM
  assert.equal(slotOf("13:30"), 6);
  assert.equal(slotOf("23:59:59"), 11);
  assert.equal(slotLabel(0), "12 AM – 2 AM");
  assert.equal(slotLabel(6), "12 PM – 2 PM");
  assert.equal(slotLabel(11), "10 PM – 12 AM");
});

test("slot breakdown: margin and open position", () => {
  const rows = slotBreakdown([
    mk("customer", "10:15:00", 100, 150000),
    mk("customer", "11:45:00", 50, 160000),
    mk("distributor", "11:00:00", 120, 149000),
    mk("customer", "14:10:00", 20, 155000),
  ]);
  const r5 = rows[5]; // 10 AM – 12 PM
  assert.equal(r5.customer.grams, 150);
  assert.equal(r5.distributor.avgRate, 149000);
  assert.ok(Math.abs(r5.marginPer10g! - 4333.333) < 0.01);
  assert.equal(r5.netGrams, 30);
  assert.equal(r5.runningOpenGrams, 30);
  const r7 = rows[7]; // 2 PM – 4 PM
  assert.equal(r7.marginPer10g, null); // no distributor buy in this slot
  assert.equal(r7.runningOpenGrams, 50);
  assert.equal(rows[11].runningOpenGrams, 50);
});

test("nowInIST is independent of machine timezone", () => {
  // 2026-12-12 20:00 UTC = 2026-12-13 01:30 IST
  const n = nowInIST(new Date(Date.UTC(2026, 11, 12, 20, 0)));
  assert.deepEqual(n, { date: "2026-12-13", time: "01:30" });
});

test("shiftDate crosses month/year boundaries", () => {
  assert.equal(shiftDate("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDate("2026-03-01", -1), "2026-02-28");
});
