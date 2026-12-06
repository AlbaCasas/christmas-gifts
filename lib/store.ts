/** All reads and writes. Each write is one SQL statement, so each write is atomic. */
import { randomBytes, randomUUID } from "node:crypto";
import { sql, type Row } from "./db.ts";
import { defaultReyes, todayIn, type Day } from "./rules.ts";

export type Person = {
  id: string;
  token: string;
  name: string;
  budgetCents: number;
  isChild: boolean;
  sentAt: string | null;
};

export type Gift = {
  id: string;
  personId: string;
  title: string;
  priceCents: number;
  /** A link to a web shop, with the time the shop takes to deliver. */
  url: string | null;
  shippingDays: number | null;
  /** The name of a shop in the street. A gift can also have no shop at all. */
  place: string | null;
  buyerId: string | null;
  bought: boolean;
};

export type Settings = {
  reyes: Day;
  /** null: the app calculates the limit from the budgets. */
  maxPriceCents: number | null;
  drawnAt: string | null;
};

const toPerson = (r: Row): Person => ({
  id: r.id as string,
  token: r.token as string,
  name: r.name as string,
  budgetCents: Number(r.budget_cents),
  isChild: Boolean(r.is_child),
  sentAt: (r.sent_at as string | null) ?? null,
});

const toGift = (r: Row): Gift => ({
  id: r.id as string,
  personId: r.person_id as string,
  title: r.title as string,
  priceCents: Number(r.price_cents),
  url: (r.url as string | null) ?? null,
  shippingDays: r.shipping_days === null || r.shipping_days === undefined ? null : Number(r.shipping_days),
  place: (r.place as string | null) ?? null,
  buyerId: (r.buyer_id as string | null) ?? null,
  bought: Boolean(r.bought),
});

const now = () => new Date().toISOString();

// Settings

export async function getSettings(): Promise<Settings> {
  const [row] = await sql(`SELECT reyes_date, max_price_cents, drawn_at FROM settings WHERE id = 1`);
  return {
    reyes: (row?.reyes_date as string | null) ?? defaultReyes(todayIn()),
    maxPriceCents: row?.max_price_cents === null || row?.max_price_cents === undefined ? null : Number(row.max_price_cents),
    drawnAt: (row?.drawn_at as string | null) ?? null,
  };
}

export async function saveSettings(reyes: Day, maxPriceCents: number | null): Promise<void> {
  await sql(`UPDATE settings SET reyes_date = $1, max_price_cents = $2 WHERE id = 1`, [reyes, maxPriceCents]);
}

// People

export async function listPeople(): Promise<Person[]> {
  return (await sql(`SELECT * FROM people ORDER BY seq`)).map(toPerson);
}

export async function findPersonByToken(token: string): Promise<Person | null> {
  const [row] = await sql(`SELECT * FROM people WHERE token = $1`, [token]);
  return row ? toPerson(row) : null;
}

export async function createPerson(name: string, budgetCents: number, isChild: boolean): Promise<void> {
  // 96 random bits. The link is the only key of each person, so it must be hard to guess.
  const token = randomBytes(12).toString("base64url");
  await sql(
    `INSERT INTO people (id, token, name, budget_cents, is_child, created_at) VALUES ($1, $2, $3, $4, $5, $6)`,
    [randomUUID(), token, name, isChild ? 0 : budgetCents, isChild, now()],
  );
}

export async function updateBudget(personId: string, budgetCents: number): Promise<void> {
  await sql(`UPDATE people SET budget_cents = $2 WHERE id = $1 AND is_child = FALSE`, [personId, budgetCents]);
}

export async function deletePerson(personId: string): Promise<void> {
  await sql(`DELETE FROM people WHERE id = $1`, [personId]);
}

export async function setSent(personId: string, sent: boolean): Promise<void> {
  await sql(`UPDATE people SET sent_at = $2 WHERE id = $1`, [personId, sent ? now() : null]);
}

// Gifts

export async function listGifts(): Promise<Gift[]> {
  return (await sql(`SELECT * FROM gifts ORDER BY seq`)).map(toGift);
}

export async function listGiftsOf(personId: string): Promise<Gift[]> {
  return (await sql(`SELECT * FROM gifts WHERE person_id = $1 ORDER BY seq`, [personId])).map(toGift);
}

export async function createGift(personId: string, title: string, priceCents: number): Promise<string> {
  const id = randomUUID();
  await sql(
    `INSERT INTO gifts (id, person_id, title, price_cents, created_at) VALUES ($1, $2, $3, $4, $5)`,
    [id, personId, title, priceCents, now()],
  );
  return id;
}

/** Where to buy a gift: a web shop (link and delivery time), a shop in the street (its name), or nothing. */
export async function setGiftShop(
  personId: string,
  giftId: string,
  url: string | null,
  shippingDays: number | null,
  place: string | null = null,
): Promise<void> {
  await sql(`UPDATE gifts SET url = $3, shipping_days = $4, place = $5 WHERE id = $1 AND person_id = $2`, [
    giftId,
    personId,
    url,
    url ? shippingDays : null,
    url ? null : place,
  ]);
}

export async function deleteGift(personId: string, giftId: string): Promise<void> {
  await sql(`DELETE FROM gifts WHERE id = $1 AND person_id = $2`, [giftId, personId]);
}

// Purchases

export type Errand = Gift & { ownerName: string };

export async function listErrands(buyerId: string): Promise<Errand[]> {
  const rows = await sql(
    `SELECT g.*, p.name AS owner_name
       FROM gifts g JOIN people p ON p.id = g.person_id
      WHERE g.buyer_id = $1
      ORDER BY p.name, g.seq`,
    [buyerId],
  );
  return rows.map((r) => ({ ...toGift(r), ownerName: r.owner_name as string }));
}

export async function setBought(buyerId: string, giftId: string, bought: boolean): Promise<void> {
  await sql(`UPDATE gifts SET bought = $3 WHERE id = $1 AND buyer_id = $2`, [giftId, buyerId, bought]);
}

// The draw

/** Saves a whole draw in one statement. Gifts that are not in the list lose their buyer. */
export async function saveDraw(assignments: { giftId: string; buyerId: string }[]): Promise<void> {
  await sql(
    `WITH mark AS (UPDATE settings SET drawn_at = $2 WHERE id = 1 RETURNING id)
     UPDATE gifts
        SET bought = FALSE,
            buyer_id = (
              SELECT a."buyerId"
                FROM jsonb_to_recordset($1::jsonb) AS a("giftId" TEXT, "buyerId" TEXT)
               WHERE a."giftId" = gifts.id
            )`,
    [JSON.stringify(assignments), now()],
  );
}

export async function clearDraw(): Promise<void> {
  await sql(
    `WITH mark AS (UPDATE settings SET drawn_at = NULL WHERE id = 1 RETURNING id)
     UPDATE gifts SET buyer_id = NULL, bought = FALSE`,
  );
}
