/**
 * Shared settings. Browser code imports this file, so do not put secrets here.
 * The admin password is in lib/auth.ts.
 */

/** Each person receives between MIN_GIFTS and MAX_GIFTS gifts. */
export const MIN_GIFTS = 2;
export const MAX_GIFTS = 3;

/** Number of valid gifts we ask each person to add, so the result is a surprise. */
export const WISHLIST_GOAL = 4;

/** Days the buyer must have, after today, to buy a gift that still arrives on time. */
export const BUY_MARGIN_DAYS = 2;

/** The family lives in Spain. All dates use this time zone. */
export const TIME_ZONE = "Europe/Madrid";

/**
 * Shipping choices. `days` is the longest time in the range,
 * so the app never promises an arrival date that is too early.
 */
export const SHIPPING_OPTIONS = [
  { days: 2, label: "1 o 2 días" },
  { days: 7, label: "1 semana" },
  { days: 14, label: "2 semanas" },
  { days: 21, label: "3 semanas" },
  { days: 35, label: "Más de 3 semanas" },
] as const;

export function shippingLabel(days: number): string {
  return SHIPPING_OPTIONS.find((o) => o.days === days)?.label ?? `${days} días`;
}
