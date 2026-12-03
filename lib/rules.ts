/**
 * Pure rules: dates, prices and gift status.
 * No database and no framework code, so these rules are easy to test.
 */
import { BUY_MARGIN_DAYS, MAX_GIFTS, TIME_ZONE } from "./config.ts";

/** A calendar day as `YYYY-MM-DD`. Plain string comparison gives date order. */
export type Day = string;

/**
 * incomplete: the shop link or the shipping time is missing.
 * late: it does not arrive before Reyes.
 * pricey: it costs more than the limit for one gift.
 */
export type GiftStatus = "ok" | "pricey" | "late" | "incomplete";

export function addDays(day: Day, n: number): Day {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + n));
  return date.toISOString().slice(0, 10);
}

export function todayIn(timeZone: string = TIME_ZONE, now: Date = new Date()): Day {
  // The en-CA locale formats a date as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}

/** The next 6 January on or after `today`. */
export function defaultReyes(today: Day): Day {
  const year = Number(today.slice(0, 4));
  const thisYear = `${year}-01-06`;
  return today <= thisYear ? thisYear : `${year + 1}-01-06`;
}

/** Last day to buy a gift so it arrives the day before Reyes. */
export function buyBy(reyes: Day, shippingDays: number): Day {
  return addDays(reyes, -1 - shippingDays);
}

/** A gift is late when the buyer does not have BUY_MARGIN_DAYS left to buy it. */
export function isLate(
  reyes: Day,
  shippingDays: number,
  today: Day,
  marginDays: number = BUY_MARGIN_DAYS,
): boolean {
  return buyBy(reyes, shippingDays) < addDays(today, marginDays);
}

/**
 * Automatic price limit for one gift, in cents.
 * If each person receives MAX_GIFTS gifts, the mean price must not be more
 * than the total budget divided by the number of gifts. Rounded down to 1 euro.
 */
export function autoMaxPrice(people: { budgetCents: number; isChild: boolean }[]): number {
  if (people.length === 0) return 0;
  const total = people.reduce((sum, p) => sum + (p.isChild ? 0 : p.budgetCents), 0);
  const perGift = total / (people.length * MAX_GIFTS);
  return Math.floor(perGift / 100) * 100;
}

export function giftStatus(
  gift: { priceCents: number; shippingDays: number | null; url: string | null },
  ctx: { reyes: Day; today: Day; maxPriceCents: number },
): GiftStatus {
  if (!gift.url || gift.shippingDays === null) return "incomplete";
  if (isLate(ctx.reyes, gift.shippingDays, ctx.today)) return "late";
  if (gift.priceCents > ctx.maxPriceCents) return "pricey";
  return "ok";
}

/** Whole days from `today` to `reyes`. Never negative. */
export function daysUntil(reyes: Day, today: Day): number {
  const ms = Date.parse(`${reyes}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 86_400_000));
}

/**
 * Gifts of one person that go into the draw.
 * Late and incomplete gifts never go in. Gifts above the price limit go in only
 * when the person has fewer than MAX_GIFTS gifts within the limit, cheapest first.
 */
export function drawPool<T extends { priceCents: number; status: GiftStatus }>(gifts: T[]): T[] {
  const ok = gifts.filter((g) => g.status === "ok");
  if (ok.length >= MAX_GIFTS) return ok;
  const pricey = gifts
    .filter((g) => g.status === "pricey")
    .sort((a, b) => a.priceCents - b.priceCents);
  return [...ok, ...pricey.slice(0, MAX_GIFTS - ok.length)];
}

/** Parses "39,99", "39.99" or "40 €" to cents. Returns null if the text is not a price. */
export function parsePrice(text: string): number | null {
  const clean = text.replace(/[€\s]/g, "").replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** Adds https:// when it is missing. Returns null if the text is not a web link. */
export function parseLink(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function shopName(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
