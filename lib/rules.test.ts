import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays,
  autoMaxPrice,
  buyBy,
  daysUntil,
  defaultReyes,
  drawPool,
  giftStatus,
  isLate,
  parseLink,
  parsePrice,
  todayIn,
} from "./rules.ts";

const REYES = "2027-01-06";

test("addDays crosses months and years", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-01-06", -8), "2026-12-29");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("today uses the time zone of the family, not of the server", () => {
  // 23:30 UTC on 5 January is already 6 January in Madrid.
  assert.equal(todayIn("Europe/Madrid", new Date("2027-01-05T23:30:00Z")), "2027-01-06");
  assert.equal(todayIn("UTC", new Date("2027-01-05T23:30:00Z")), "2027-01-05");
});

test("the default Reyes is the next 6 January", () => {
  assert.equal(defaultReyes("2026-12-03"), "2027-01-06");
  assert.equal(defaultReyes("2027-01-06"), "2027-01-06");
  assert.equal(defaultReyes("2027-01-07"), "2028-01-06");
});

test("the last day to buy leaves time for shipping, and the gift arrives on 5 January", () => {
  assert.equal(buyBy(REYES, 7), "2026-12-29");
  assert.equal(buyBy(REYES, 2), "2027-01-03");
  assert.equal(buyBy(REYES, 35), "2026-12-01");
});

test("a gift is late when the buyer has fewer than 2 days left to buy it", () => {
  assert.equal(isLate(REYES, 35, "2026-12-03"), true, "more than 3 weeks, on 3 December");
  assert.equal(isLate(REYES, 21, "2026-12-03"), false, "3 weeks, on 3 December");
  assert.equal(isLate(REYES, 21, "2026-12-13"), false, "last day with margin");
  assert.equal(isLate(REYES, 21, "2026-12-14"), true, "margin is gone");
  assert.equal(isLate(REYES, 2, "2027-01-01"), false);
  assert.equal(isLate(REYES, 2, "2027-01-02"), true);
});

test("days until Reyes", () => {
  assert.equal(daysUntil(REYES, "2026-12-03"), 34);
  assert.equal(daysUntil(REYES, "2027-01-06"), 0);
  assert.equal(daysUntil(REYES, "2027-01-09"), 0);
});

test("the automatic price limit shares the adult budget between all gifts", () => {
  const people = [
    { budgetCents: 12000, isChild: false },
    { budgetCents: 12000, isChild: false },
    { budgetCents: 0, isChild: true },
  ];
  // 240 euros for 3 people x 3 gifts = 26.67, rounded down to 26.
  assert.equal(autoMaxPrice(people), 2600);
  assert.equal(autoMaxPrice([]), 0);
});

test("gift status: late, pricey, ok", () => {
  const ctx = { reyes: REYES, today: "2026-12-03", maxPriceCents: 4000 };
  // A gift with no shop, or with a shop in the street, is ready.
  assert.equal(giftStatus({ priceCents: 3000, shippingDays: null, url: null }, ctx), "ok");
  assert.equal(giftStatus({ priceCents: 9000, shippingDays: null, url: null }, ctx), "pricey");
  assert.equal(giftStatus({ priceCents: 3000, shippingDays: 35, url: "https://a.es" }, ctx), "late");
  assert.equal(giftStatus({ priceCents: 9000, shippingDays: 7, url: "https://a.es" }, ctx), "pricey");
  assert.equal(giftStatus({ priceCents: 4000, shippingDays: 7, url: "https://a.es" }, ctx), "ok");
});

test("the draw pool takes pricey gifts only to reach 3", () => {
  const g = (priceCents: number, status: "ok" | "pricey" | "late") => ({ priceCents, status });
  const four = [g(10, "ok"), g(20, "ok"), g(30, "ok"), g(90, "pricey")];
  assert.deepEqual(drawPool(four).map((x) => x.priceCents), [10, 20, 30]);
  const mixed = [g(10, "ok"), g(95, "pricey"), g(60, "pricey"), g(5, "late")];
  assert.deepEqual(drawPool(mixed).map((x) => x.priceCents), [10, 60, 95]);
});

test("prices accept a comma, a point and the euro sign", () => {
  assert.equal(parsePrice("39,99"), 3999);
  assert.equal(parsePrice("39.9"), 3990);
  assert.equal(parsePrice(" 40 € "), 4000);
  assert.equal(parsePrice("0"), 0);
  assert.equal(parsePrice("gratis"), null);
  assert.equal(parsePrice("-5"), null);
  assert.equal(parsePrice("1.234,50"), null);
});

test("links get https and must be web links", () => {
  assert.equal(parseLink("tienda.es/zapatillas"), "https://tienda.es/zapatillas");
  assert.equal(parseLink("https://www.tienda.es/a?b=1"), "https://www.tienda.es/a?b=1");
  assert.equal(parseLink("javascript:alert(1)"), null);
  assert.equal(parseLink("hola"), null);
  assert.equal(parseLink(""), null);
});
