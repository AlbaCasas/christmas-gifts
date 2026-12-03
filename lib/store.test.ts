import assert from "node:assert/strict";
import { test } from "node:test";

// A fresh in-memory Postgres for this file.
process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;

const store = await import("./store.ts");

test("a full round trip: people, gifts, draw, purchases", async () => {
  const settings = await store.getSettings();
  assert.match(settings.reyes, /^\d{4}-01-06$/);
  assert.equal(settings.maxPriceCents, null);
  assert.equal(settings.drawnAt, null);

  await store.createPerson("Lucía", 12000, false);
  await store.createPerson("Carmen", 15000, false);
  await store.createPerson("Daniela", 9999, true);
  const people = await store.listPeople();
  assert.deepEqual(people.map((p) => p.name), ["Lucía", "Carmen", "Daniela"]);
  const [lucia, carmen, daniela] = people;
  assert.equal(daniela.budgetCents, 0, "a child never has a budget");
  assert.equal(new Set(people.map((p) => p.token)).size, 3);
  assert.ok(lucia.token.length >= 16);
  assert.equal((await store.findPersonByToken(lucia.token))?.id, lucia.id);
  assert.equal(await store.findPersonByToken("nope"), null);

  const g1 = await store.createGift(lucia.id, "Zapatillas", 3800);
  const g2 = await store.createGift(lucia.id, "Novela", 2200);
  const g3 = await store.createGift(daniela.id, "Puzzle", 1500);
  let gifts = await store.listGiftsOf(lucia.id);
  assert.equal(gifts.length, 2);
  assert.equal(gifts[0].url, null);
  assert.equal(gifts[0].shippingDays, null);

  await store.setGiftShop(lucia.id, g1, "https://deportes.es/z", 2);
  await store.setGiftShop(carmen.id, g2, "https://hack.es", 2); // not the owner: no effect
  gifts = await store.listGiftsOf(lucia.id);
  assert.equal(gifts.find((g) => g.id === g1)?.url, "https://deportes.es/z");
  assert.equal(gifts.find((g) => g.id === g1)?.shippingDays, 2);
  assert.equal(gifts.find((g) => g.id === g2)?.url, null);

  await store.setSent(lucia.id, true);
  assert.ok((await store.findPersonByToken(lucia.token))?.sentAt);
  await store.setSent(lucia.id, false);
  assert.equal((await store.findPersonByToken(lucia.token))?.sentAt, null);

  await store.saveDraw([
    { giftId: g1, buyerId: carmen.id },
    { giftId: g3, buyerId: lucia.id },
  ]);
  assert.ok((await store.getSettings()).drawnAt);
  const errands = await store.listErrands(carmen.id);
  assert.deepEqual(errands.map((e) => [e.title, e.ownerName]), [["Zapatillas", "Lucía"]]);
  assert.equal((await store.listErrands(daniela.id)).length, 0);

  await store.setBought(lucia.id, g1, true); // not the buyer: no effect
  assert.equal((await store.listErrands(carmen.id))[0].bought, false);
  await store.setBought(carmen.id, g1, true);
  assert.equal((await store.listErrands(carmen.id))[0].bought, true);

  // A second draw replaces the first one completely.
  await store.saveDraw([{ giftId: g2, buyerId: carmen.id }]);
  const again = await store.listErrands(carmen.id);
  assert.deepEqual(again.map((e) => e.title), ["Novela"]);
  assert.equal(again[0].bought, false);
  assert.equal((await store.listErrands(lucia.id)).length, 0);

  await store.clearDraw();
  assert.equal((await store.getSettings()).drawnAt, null);
  assert.equal((await store.listGifts()).filter((g) => g.buyerId).length, 0);

  await store.saveSettings("2027-01-06", 4000);
  assert.deepEqual(await store.getSettings(), { reyes: "2027-01-06", maxPriceCents: 4000, drawnAt: null });
  await store.updateBudget(lucia.id, 9000);
  await store.updateBudget(daniela.id, 9000); // a child: no effect
  const after = await store.listPeople();
  assert.equal(after.find((p) => p.id === lucia.id)?.budgetCents, 9000);
  assert.equal(after.find((p) => p.id === daniela.id)?.budgetCents, 0);

  await store.deleteGift(carmen.id, g1); // not the owner: no effect
  assert.equal((await store.listGiftsOf(lucia.id)).length, 2);
  await store.deleteGift(lucia.id, g1);
  assert.equal((await store.listGiftsOf(lucia.id)).length, 1);

  await store.deletePerson(lucia.id);
  assert.equal((await store.listGifts()).filter((g) => g.personId === lucia.id).length, 0, "gifts go with the person");
});
