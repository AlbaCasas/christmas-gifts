import assert from "node:assert/strict";
import { test } from "node:test";
import { fairness } from "./fairness.ts";

const adult = (budget: number, spends: number, receives: number) => ({
  isChild: false,
  budgetCents: budget * 100,
  spendsCents: spends * 100,
  receives,
});

test("no people, no score", () => {
  assert.equal(fairness([]), null);
});

test("the same part of each budget and the same number of gifts is 100", () => {
  const result = fairness([adult(100, 80, 3), adult(50, 40, 3), adult(200, 160, 3)]);
  assert.deepEqual(result, { score: 100, word: "Muy justo", spendMin: 80, spendMax: 80, receiveMin: 3, receiveMax: 3 });
});

test("a gap in the money costs up to 70 points", () => {
  // One person spends all the budget, the other spends nothing.
  const result = fairness([adult(100, 100, 3), adult(100, 0, 3)]);
  assert.equal(result?.score, 30);
  assert.equal(result?.word, "Poco justo");
});

test("a gap in the number of gifts costs up to 30 points", () => {
  // The same part of the budget, but 3 gifts and 2 gifts.
  const result = fairness([adult(100, 50, 3), adult(100, 50, 2)]);
  assert.equal(result?.score, 90);
  assert.deepEqual([result?.receiveMin, result?.receiveMax], [2, 3]);
});

test("a child gets gifts but does not count for the money", () => {
  const child = { isChild: true, budgetCents: 0, spendsCents: 0, receives: 3 };
  const result = fairness([adult(100, 90, 3), adult(100, 90, 3), child]);
  assert.equal(result?.score, 100);
  assert.deepEqual([result?.spendMin, result?.spendMax], [90, 90]);
});
