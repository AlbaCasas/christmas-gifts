import assert from "node:assert/strict";
import { test } from "node:test";
import { allocate, type AllocGift, type AllocPerson, type AllocResult } from "./allocate.ts";

/** Seeded random source, so a failed test can be repeated. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const adult = (id: string, euros: number): AllocPerson => ({ id, name: id, budget: euros * 100, isChild: false });
const child = (id: string): AllocPerson => ({ id, name: id, budget: 0, isChild: true });
const wish = (ownerId: string, ...euros: number[]): AllocGift[] =>
  euros.map((e, i) => ({ id: `${ownerId}-${i}`, ownerId, price: e * 100 }));

/** Checks every rule of the draw. Returns the number of gifts per person. */
function assertValid(people: AllocPerson[], gifts: AllocGift[], result: AllocResult, min = 2, max = 3) {
  assert.equal(result.ok, true, result.ok ? "" : result.problems.join(" "));
  if (!result.ok) throw new Error("unreachable");

  const giftById = new Map(gifts.map((g) => [g.id, g]));
  const personById = new Map(people.map((p) => [p.id, p]));
  const received = new Map(people.map((p) => [p.id, 0]));
  const spent = new Map(people.map((p) => [p.id, 0]));
  const used = new Set<string>();

  for (const a of result.assignments) {
    const gift = giftById.get(a.giftId);
    const buyer = personById.get(a.buyerId);
    assert.ok(gift, "the gift exists");
    assert.ok(buyer, "the buyer exists");
    assert.ok(!used.has(a.giftId), "a gift is given once");
    used.add(a.giftId);
    assert.notEqual(buyer.id, gift.ownerId, "nobody buys their own gift");
    assert.equal(buyer.isChild, false, "children do not buy");
    received.set(gift.ownerId, received.get(gift.ownerId)! + 1);
    spent.set(buyer.id, spent.get(buyer.id)! + gift.price);
  }
  for (const p of people) {
    assert.ok(received.get(p.id)! >= min, `${p.id} receives at least ${min}`);
    assert.ok(received.get(p.id)! <= max, `${p.id} receives at most ${max}`);
    assert.ok(spent.get(p.id)! <= p.budget, `${p.id} stays within budget`);
  }
  return { received, spent, total: result.assignments.length };
}

/**
 * Independent exhaustive solver for small families.
 * Returns the highest possible number of gifts, or null if no draw exists.
 */
function bruteForce(people: AllocPerson[], gifts: AllocGift[], min = 2, max = 3): number | null {
  const buyers = people.filter((p) => !p.isChild && p.budget > 0);
  const options = people.map((p) => {
    const own = gifts.filter((g) => g.ownerId === p.id);
    const subsets: AllocGift[][] = [];
    const walk = (start: number, current: AllocGift[]) => {
      if (current.length >= min && current.length <= max) subsets.push([...current]);
      if (current.length === max) return;
      for (let i = start; i < own.length; i++) walk(i + 1, [...current, own[i]]);
    };
    walk(0, []);
    return subsets;
  });
  if (options.some((o) => o.length === 0)) return null;

  const fits = (selection: AllocGift[]): boolean => {
    const order = [...selection].sort((a, b) => b.price - a.price);
    const left = buyers.map((b) => b.budget);
    const place = (i: number): boolean => {
      if (i === order.length) return true;
      for (let b = 0; b < buyers.length; b++) {
        if (buyers[b].id === order[i].ownerId || left[b] < order[i].price) continue;
        left[b] -= order[i].price;
        if (place(i + 1)) return true;
        left[b] += order[i].price;
      }
      return false;
    };
    return place(0);
  };

  let best: number | null = null;
  const combine = (i: number, selection: AllocGift[]) => {
    if (i === options.length) {
      if ((best === null || selection.length > best) && fits(selection)) best = selection.length;
      return;
    }
    for (const subset of options[i]) combine(i + 1, [...selection, ...subset]);
  };
  combine(0, []);
  return best;
}

test("a family with enough budget: everybody receives 3 gifts", () => {
  const people = [adult("ana", 120), adult("luis", 120), adult("marta", 120), adult("pepe", 120)];
  const gifts = people.flatMap((p) => wish(p.id, 20, 25, 30, 35, 40));
  const result = allocate(people, gifts, { rng: seeded(1) });
  const { received } = assertValid(people, gifts, result);
  for (const p of people) assert.equal(received.get(p.id), 3);
});

test("children receive gifts and never buy", () => {
  const people = [adult("ana", 150), adult("luis", 150), child("nico"), child("vera")];
  const gifts = people.flatMap((p) => wish(p.id, 15, 20, 25, 30));
  const result = allocate(people, gifts, { rng: seeded(2) });
  const { received, spent } = assertValid(people, gifts, result);
  assert.equal(received.get("nico"), 3);
  assert.equal(received.get("vera"), 3);
  assert.equal(spent.get("nico"), 0);
  assert.equal(spent.get("vera"), 0);
});

test("a tight budget gives 2 gifts to some people, never fewer", () => {
  // 3 people x 3 gifts x 20 = 180, but the family has only 150.
  const people = [adult("ana", 50), adult("luis", 50), adult("marta", 50)];
  const gifts = people.flatMap((p) => wish(p.id, 20, 20, 20, 20));
  const result = allocate(people, gifts, { rng: seeded(3) });
  const { total } = assertValid(people, gifts, result);
  assert.equal(total, 6, "2 x 20 for each buyer is the most that fits");
});

test("an adult with a budget of 0 receives but does not buy", () => {
  const people = [adult("ana", 100), adult("luis", 100), adult("abuela", 0)];
  const gifts = people.flatMap((p) => wish(p.id, 10, 15, 20));
  const result = allocate(people, gifts, { rng: seeded(4) });
  const { spent, received } = assertValid(people, gifts, result);
  assert.equal(spent.get("abuela"), 0);
  assert.equal(received.get("abuela"), 3);
});

test("a person with fewer than 2 gifts stops the draw, with their name", () => {
  const people = [adult("ana", 100), adult("luis", 100)];
  const gifts = [...wish("ana", 10, 20, 30), ...wish("luis", 10)];
  const result = allocate(people, gifts, { rng: seeded(5) });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.problems.join(" "), /luis/);
});

test("the only adult cannot receive: nobody can buy for them", () => {
  const people = [adult("ana", 100), child("nico")];
  const gifts = [...wish("ana", 10, 20), ...wish("nico", 10, 20)];
  const result = allocate(people, gifts, { rng: seeded(6) });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.problems.join(" "), /ana/);
});

test("a budget that cannot cover 2 gifts each stops the draw", () => {
  const people = [adult("ana", 30), adult("luis", 30)];
  const gifts = [...wish("ana", 20, 20, 20), ...wish("luis", 20, 20, 20)];
  const result = allocate(people, gifts, { rng: seeded(7) });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.problems.join(" "), /presupuesto/i);
});

test("gifts nobody else can pay are left out; cheaper ones are used", () => {
  const people = [adult("ana", 200), adult("luis", 40), adult("marta", 40)];
  // Only ana could pay ana's 150 gift, and she cannot buy for herself.
  const gifts = [...wish("ana", 150, 10, 12, 14), ...wish("luis", 10, 12, 14), ...wish("marta", 10, 12, 14)];
  const result = allocate(people, gifts, { rng: seeded(8) });
  assertValid(people, gifts, result);
  if (result.ok) assert.ok(!result.assignments.some((a) => a.giftId === "ana-0"));
});

test("a fit that the simple strategy misses is still found", () => {
  // ana must buy for luis and luis for ana, with exact amounts.
  const people = [adult("ana", 50), adult("luis", 50)];
  const gifts = [...wish("ana", 25, 25, 40), ...wish("luis", 20, 30, 45)];
  const result = allocate(people, gifts, { rng: seeded(9) });
  const { total } = assertValid(people, gifts, result);
  assert.equal(total, 4);
});

test("buyers with the same budget spend similar amounts", () => {
  const people = [adult("a", 100), adult("b", 100), adult("c", 100), adult("d", 100), child("k")];
  const gifts = people.flatMap((p) => wish(p.id, 18, 20, 22, 24, 26));
  for (let seed = 1; seed <= 20; seed++) {
    const result = allocate(people, gifts, { rng: seeded(seed) });
    const { spent } = assertValid(people, gifts, result);
    const amounts = ["a", "b", "c", "d"].map((id) => spent.get(id)!);
    assert.ok(Math.max(...amounts) - Math.min(...amounts) <= 3000, `seed ${seed}: ${amounts}`);
  }
});

test("in a family of 5, each person's gifts come from different buyers", () => {
  const people = [adult("a", 120), adult("b", 120), adult("c", 120), adult("d", 120), child("k")];
  const gifts = people.flatMap((p) => wish(p.id, 20, 22, 24, 26, 28));
  const owner = new Map(gifts.map((g) => [g.id, g.ownerId]));
  for (let seed = 1; seed <= 20; seed++) {
    const result = allocate(people, gifts, { rng: seeded(seed) });
    assertValid(people, gifts, result);
    if (!result.ok) continue;
    for (const p of people) {
      const buyers: string[] = result.assignments.filter((a) => owner.get(a.giftId) === p.id).map((a) => a.buyerId);
      assert.equal(new Set(buyers).size, buyers.length, `seed ${seed}: ${p.id} gets ${buyers}`);
    }
  }
});

test("the result is random: every wish is picked in some draws", () => {
  const people = [adult("ana", 200), adult("luis", 200), adult("marta", 200)];
  const gifts = people.flatMap((p) => wish(p.id, 20, 21, 22, 23, 24, 25));
  const seen = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const result = allocate(people, gifts, { rng: seeded(seed) });
    assertValid(people, gifts, result);
    if (result.ok) for (const a of result.assignments) seen.add(a.giftId);
  }
  assert.equal(seen.size, gifts.length);
});

// Set ROUNDS to run a longer check, for example: ROUNDS=6000 npm test
const ROUNDS = Number(process.env.ROUNDS ?? 600);

test(`${ROUNDS} random small families match an exhaustive search`, () => {
  const rng = seeded(2026);
  const int = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
  let solvable = 0;
  let unsolvable = 0;

  for (let round = 0; round < ROUNDS; round++) {
    const size = int(2, 4);
    const people: AllocPerson[] = [];
    for (let i = 0; i < size; i++) {
      const roll = rng();
      people.push(roll < 0.2 ? child(`p${i}`) : adult(`p${i}`, roll < 0.27 ? 0 : int(4, 24) * 5));
    }
    const gifts = people.flatMap((p) => {
      const count = rng() < 0.1 ? 1 : int(2, 4);
      const prices = Array.from({ length: count }, () => int(1, 9) * 5);
      return wish(p.id, ...prices);
    });

    const expected = bruteForce(people, gifts);
    const result = allocate(people, gifts, { rng: seeded(round + 1) });
    const label = `round ${round}: ${JSON.stringify({ people, gifts })}`;

    if (expected === null) {
      unsolvable++;
      assert.equal(result.ok, false, `a draw was returned where none exists. ${label}`);
      if (!result.ok) assert.ok(result.problems.length > 0);
    } else {
      solvable++;
      const { total } = assertValid(people, gifts, result);
      assert.equal(total, expected, `not the highest number of gifts. ${label}`);
    }
  }
  // The generator must exercise both outcomes, or this test proves little.
  assert.ok(solvable > ROUNDS / 4, `solvable: ${solvable}`);
  assert.ok(unsolvable > ROUNDS / 4, `unsolvable: ${unsolvable}`);
  console.log(`    exhaustive check: ${solvable} solvable, ${unsolvable} unsolvable`);
});

test("300 random large families obey every rule", () => {
  const rng = seeded(77);
  const int = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
  let solved = 0;

  for (let round = 0; round < 300; round++) {
    const size = int(5, 14);
    const people: AllocPerson[] = [];
    for (let i = 0; i < size; i++) {
      people.push(rng() < 0.25 ? child(`p${i}`) : adult(`p${i}`, int(6, 30) * 5));
    }
    const gifts = people.flatMap((p) => {
      const prices = Array.from({ length: int(2, 7) }, () => int(2, 14) * 5);
      return wish(p.id, ...prices);
    });
    const result = allocate(people, gifts, { rng: seeded(round + 1), trials: 120 });
    if (result.ok) {
      solved++;
      assertValid(people, gifts, result);
    } else {
      assert.ok(result.problems.length > 0);
    }
  }
  assert.ok(solved > 150, `solved: ${solved}`);
});

test("a family of 14 is solved in well under a second", () => {
  const people = [
    ...Array.from({ length: 10 }, (_, i) => adult(`a${i}`, 150)),
    ...Array.from({ length: 4 }, (_, i) => child(`k${i}`)),
  ];
  const gifts = people.flatMap((p) => wish(p.id, 15, 20, 25, 30, 35, 40));
  const start = performance.now();
  const result = allocate(people, gifts, { rng: seeded(11) });
  const ms = performance.now() - start;
  assertValid(people, gifts, result);
  assert.ok(ms < 1000, `took ${ms.toFixed(0)} ms`);
});
