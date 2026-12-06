"use server";

/**
 * Every change to the data goes through this file.
 * Each action checks who calls it: a personal link token, or the admin cookie.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { closeAdminSession, hasPassword, isAdmin, isPassword, openAdminSession } from "@/lib/auth";
import { MIN_GIFTS, SHIPPING_OPTIONS } from "@/lib/config";
import { giftStatus, parseLink, parsePrice } from "@/lib/rules";
import * as store from "@/lib/store";
import { computeDraw, readyCount, rulesFor } from "@/lib/view";

export type Result = { ok: true } | { ok: false; error: string };

const MAX_WISHES = 12;
const fail = (error: string): Result => ({ ok: false, error });
const done = (): Result => {
  revalidatePath("/", "layout");
  return { ok: true };
};

// Actions of one person. The token in the link is the key.

type Writer =
  | { error: string }
  | { error: null; person: store.Person; settings: store.Settings; drawn: boolean };

async function writer(token: string): Promise<Writer> {
  const person = await store.findPersonByToken(token);
  if (!person) return { error: "Este enlace no es válido." };
  const settings = await store.getSettings();
  return { error: null, person, settings, drawn: settings.drawnAt !== null };
}

/**
 * Adds a wish. The shop link and the shipping time are optional here:
 * the person can add them later with `setShop`.
 */
export async function addWish(
  token: string,
  title: string,
  price: string,
  link?: string,
  shippingDays?: number,
): Promise<Result> {
  const who = await writer(token);
  if (who.error !== null) return fail(who.error);
  if (who.drawn) return fail("El reparto ya está hecho. La carta está cerrada.");

  const name = title.trim().replace(/\s+/g, " ");
  if (name.length < 2) return fail("Escribe qué regalo es.");
  if (name.length > 80) return fail("El nombre es demasiado largo.");
  const cents = parsePrice(price);
  if (cents === null || cents <= 0) return fail("Escribe el precio en euros. Por ejemplo: 25");

  let shop: { url: string; days: number } | null = null;
  if (link !== undefined && link.trim() !== "") {
    const url = parseLink(link);
    if (!url) return fail("Ese enlace no parece de una tienda. Cópialo de la página del producto.");
    const days = SHIPPING_OPTIONS.find((o) => o.days === shippingDays)?.days;
    if (days === undefined) return fail("Elige cuánto tarda en llegar.");
    shop = { url, days };
  }

  if ((await store.listGiftsOf(who.person.id)).length >= MAX_WISHES) {
    return fail(`La carta admite ${MAX_WISHES} regalos. Quita uno para añadir otro.`);
  }

  const giftId = await store.createGift(who.person.id, name, cents);
  if (shop) await store.setGiftShop(who.person.id, giftId, shop.url, shop.days);
  return done();
}

export async function setShop(token: string, giftId: string, link: string, shippingDays: number): Promise<Result> {
  const who = await writer(token);
  if (who.error !== null) return fail(who.error);
  if (who.drawn) return fail("El reparto ya está hecho. La carta está cerrada.");

  const url = parseLink(link);
  if (!url) return fail("Ese enlace no parece de una tienda. Cópialo de la página del producto.");
  if (!SHIPPING_OPTIONS.some((o) => o.days === shippingDays)) return fail("Elige cuánto tarda en llegar.");

  await store.setGiftShop(who.person.id, giftId, url, shippingDays);
  return done();
}

export async function removeWish(token: string, giftId: string): Promise<Result> {
  const who = await writer(token);
  if (who.error !== null) return fail(who.error);
  if (who.drawn) return fail("El reparto ya está hecho. La carta está cerrada.");
  await store.deleteGift(who.person.id, giftId);
  return done();
}

export async function sendLetter(token: string): Promise<Result> {
  const who = await writer(token);
  if (who.error !== null) return fail(who.error);
  if (who.drawn) return fail("El reparto ya está hecho.");

  const [people, gifts] = await Promise.all([store.listPeople(), store.listGiftsOf(who.person.id)]);
  const rules = rulesFor(who.settings, people);
  const ready = readyCount(gifts.map((g) => ({ ...g, status: giftStatus(g, rules) })));
  if (ready < MIN_GIFTS) return fail(`La carta necesita ${MIN_GIFTS} regalos con tienda.`);

  await store.setSent(who.person.id, true);
  return done();
}

export async function reopenLetter(token: string): Promise<Result> {
  const who = await writer(token);
  if (who.error !== null) return fail(who.error);
  if (who.drawn) return fail("El reparto ya está hecho. La carta está cerrada.");
  await store.setSent(who.person.id, false);
  return done();
}

export async function markBought(token: string, giftId: string, bought: boolean): Promise<Result> {
  const who = await writer(token);
  if (who.error !== null) return fail(who.error);
  await store.setBought(who.person.id, giftId, bought);
  return done();
}

// Admin actions. The cookie is the key.

export async function adminLogin(_previous: Result | null, form: FormData): Promise<Result> {
  if (!hasPassword()) return fail("Falta la contraseña. Añade ADMIN_PASSWORD en Vercel y vuelve a desplegar.");
  if (!isPassword(String(form.get("password") ?? ""))) return fail("Esa no es la contraseña.");
  await openAdminSession();
  return done();
}

export async function adminLogout(): Promise<void> {
  await closeAdminSession();
  redirect("/");
}

export async function addPerson(name: string, budget: string, isChild: boolean): Promise<Result> {
  if (!(await isAdmin())) return fail("Tu sesión ha caducado. Vuelve a entrar.");
  const clean = name.trim().replace(/\s+/g, " ");
  if (clean.length < 1) return fail("Escribe un nombre.");
  if (clean.length > 40) return fail("El nombre es demasiado largo.");
  let cents = 0;
  if (!isChild) {
    const parsed = parsePrice(budget);
    if (parsed === null) return fail("Escribe el presupuesto en euros. Por ejemplo: 120");
    cents = parsed;
  }
  const people = await store.listPeople();
  if (people.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
    return fail(`Ya hay alguien que se llama ${clean}. Añade un apellido o un mote.`);
  }
  await store.createPerson(clean, cents, isChild);
  return done();
}

export async function setBudget(personId: string, budget: string): Promise<Result> {
  if (!(await isAdmin())) return fail("Tu sesión ha caducado. Vuelve a entrar.");
  const cents = parsePrice(budget);
  if (cents === null) return fail("Escribe el presupuesto en euros. Por ejemplo: 120");
  if ((await store.getSettings()).drawnAt) return fail("Deshaz el reparto antes de cambiar presupuestos.");
  await store.updateBudget(personId, cents);
  return done();
}

export async function removePerson(personId: string): Promise<Result> {
  if (!(await isAdmin())) return fail("Tu sesión ha caducado. Vuelve a entrar.");
  if ((await store.getSettings()).drawnAt) return fail("Deshaz el reparto antes de quitar a alguien.");
  await store.deletePerson(personId);
  return done();
}

export async function saveRules(reyes: string, maxPrice: string): Promise<Result> {
  if (!(await isAdmin())) return fail("Tu sesión ha caducado. Vuelve a entrar.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reyes) || Number.isNaN(Date.parse(reyes))) return fail("Elige una fecha.");
  let cents: number | null = null;
  if (maxPrice.trim() !== "") {
    cents = parsePrice(maxPrice);
    if (cents === null || cents <= 0) return fail("Escribe el máximo en euros, o déjalo vacío.");
  }
  await store.saveSettings(reyes, cents);
  return done();
}

export type DrawResult = { ok: true } | { ok: false; problems: string[] };

export async function runDraw(): Promise<DrawResult> {
  if (!(await isAdmin())) return { ok: false, problems: ["Tu sesión ha caducado. Vuelve a entrar."] };
  const [settings, people, gifts] = await Promise.all([store.getSettings(), store.listPeople(), store.listGifts()]);
  const result = computeDraw(people, gifts, rulesFor(settings, people));
  if (!result.ok) return result;
  await store.saveDraw(result.assignments);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function undoDraw(): Promise<Result> {
  if (!(await isAdmin())) return fail("Tu sesión ha caducado. Vuelve a entrar.");
  await store.clearDraw();
  return done();
}
