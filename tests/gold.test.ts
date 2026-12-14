// Run with: npm test   (uses Node's built-in test runner + type stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildRounds,
  nowInIST,
  orderValue,
  stats,
  type Order,
} from "../src/lib/gold.ts";

let seq = 0;
const mk = (
  side: Order["side"],
  date: string,
  time: string,
  grams: number,
  rate: number,
): Order => ({
  id: String(++seq),
  side,
  order_date: date,
  order_time: time,
  payment_date: null,
  grams,
  rate_per_10g: rate,
  party: null,
  notes: null,
  done: false,
  created_at: `2026-01-01T00:00:${String(seq).padStart(2, "0")}Z`,
});
const D = "2026-12-14";

test("order value = grams × rate per 10g ÷ 10", () => {
  assert.equal(orderValue({ grams: 100, rate_per_10g: 150000 }), 1500000);
});

test("weighted average rate, not simple average", () => {
  const s = stats([
    { grams: 100, rate_per_10g: 150000 },
    { grams: 50, rate_per_10g: 160000 },
  ]);
  assert.equal(s.value, 2300000);
  assert.ok(Math.abs(s.avgRate! - 153333.3333) < 0.01);
});

test("flow: customer minus, distributor plus, round closes at 0 and averages restart", () => {
  const rounds = buildRounds([
    // round 1: 100 + 200 sold, 300 bought → back to 0
    mk("customer", D, "10:00:00", 100, 125000),
    mk("customer", D, "10:30:00", 200, 127000),
    mk("distributor", D, "11:00:00", 300, 124800),
    // round 2 starts fresh
    mk("customer", D, "12:00:00", 50, 130000),
  ]);
  assert.equal(rounds.length, 2);

  const [r1, r2] = rounds;
  assert.equal(r1.closed, true);
  assert.deepEqual(
    r1.rows.map((r) => [r.signedGrams, r.position]),
    [[-100, -100], [-200, -300], [300, 0]],
  );
  // running customer avg inside round 1
  assert.equal(r1.rows[0].sideAvg, 125000);
  assert.ok(Math.abs(r1.rows[1].sideAvg! - 126333.333) < 0.01);
  assert.equal(r1.distributor.avgRate, 124800);
  // profit = sold value − bought value = (12,50,000 + 25,40,000) − 37,44,000
  assert.equal(r1.profit, 46000);

  assert.equal(r2.closed, false);
  assert.equal(r2.rows[0].sideAvg, 130000); // not mixed with round 1
  assert.equal(r2.position, -50);
  assert.equal(r2.profit, null);
});

test("flow is sorted by date, then time, across days", () => {
  const rounds = buildRounds([
    mk("distributor", "2026-12-15", "09:00:00", 100, 124000),
    mk("customer", "2026-12-14", "18:00:00", 100, 125000),
  ]);
  assert.equal(rounds.length, 1);
  assert.equal(rounds[0].rows[0].order.side, "customer");
  assert.equal(rounds[0].closed, true);
});

test("buying more than sold does not close the round", () => {
  const rounds = buildRounds([
    mk("customer", D, "10:00:00", 100, 125000),
    mk("distributor", D, "10:10:00", 150, 124000),
  ]);
  assert.equal(rounds.length, 1);
  assert.equal(rounds[0].closed, false);
  assert.equal(rounds[0].position, 50);
});

test("no float noise when closing a round", () => {
  const rounds = buildRounds([
    mk("customer", D, "10:00:00", 0.1, 150000),
    mk("customer", D, "10:01:00", 0.2, 150000),
    mk("distributor", D, "10:02:00", 0.3, 150000),
  ]);
  assert.equal(rounds[0].closed, true);
});

test("nowInIST is independent of machine timezone", () => {
  // 2026-12-12 20:00 UTC = 2026-12-13 01:30 IST
  const n = nowInIST(new Date(Date.UTC(2026, 11, 12, 20, 0)));
  assert.deepEqual(n, { date: "2026-12-13", time: "01:30" });
});
