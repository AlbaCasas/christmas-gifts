/** Builds the data each screen needs from the database rows. Server code only. */
import { fairness, type Fairness } from "./fairness";
import { allocate, type AllocResult } from "./allocate.ts";
import { MAX_GIFTS, MIN_GIFTS, WISHLIST_GOAL } from "./config.ts";
import { euros } from "./format.ts";
import {
  addDays,
  autoMaxPrice,
  buyBy,
  daysUntil,
  drawPool,
  giftStatus,
  shopName,
  todayIn,
  type Day,
  type GiftStatus,
} from "./rules.ts";
import {
  findPersonByToken,
  getSettings,
  listErrands,
  listGifts,
  listGiftsOf,
  listPeople,
  type Gift,
  type Person,
  type Settings,
} from "./store.ts";

export type Rules = { reyes: Day; today: Day; maxPriceCents: number; autoMaxCents: number };

export function rulesFor(settings: Settings, people: Person[], today: Day = todayIn()): Rules {
  const autoMaxCents = autoMaxPrice(people);
  return { reyes: settings.reyes, today, maxPriceCents: settings.maxPriceCents ?? autoMaxCents, autoMaxCents };
}

// The journey of one person

export type WishView = {
  id: string;
  title: string;
  priceCents: number;
  url: string | null;
  shop: string;
  shippingDays: number | null;
  /** The name of a shop in the street. */
  place: string | null;
  status: GiftStatus;
};

export type ErrandView = {
  id: string;
  title: string;
  priceCents: number;
  url: string | null;
  shop: string;
  /** The name of a shop in the street. */
  place: string | null;
  ownerName: string;
  buyBy: Day;
  /** soon: 3 days or fewer. overdue: the last day to buy has passed. */
  urgency: "calm" | "soon" | "overdue";
  bought: boolean;
};

export type JourneyData = {
  token: string;
  name: string;
  isChild: boolean;
  budgetCents: number;
  sent: boolean;
  reyes: Day;
  today: Day;
  daysLeft: number;
  maxPriceCents: number;
  /** null before the draw. Changes with each draw, so the reveal plays again. */
  drawId: string | null;
  wishes: WishView[];
  errands: ErrandView[];
};

function toWish(gift: Gift, rules: Rules): WishView {
  return {
    id: gift.id,
    title: gift.title,
    priceCents: gift.priceCents,
    url: gift.url,
    shop: gift.url ? shopName(gift.url) : "",
    shippingDays: gift.shippingDays,
    place: gift.place,
    status: giftStatus(gift, rules),
  };
}

export async function loadJourney(token: string): Promise<JourneyData | null> {
  const person = await findPersonByToken(token);
  if (!person) return null;

  const [settings, people, gifts] = await Promise.all([getSettings(), listPeople(), listGiftsOf(person.id)]);
  const rules = rulesFor(settings, people);
  const drawn = settings.drawnAt !== null;
  const errands = drawn && !person.isChild ? await listErrands(person.id) : [];

  return {
    token,
    name: person.name,
    isChild: person.isChild,
    budgetCents: person.budgetCents,
    sent: person.sentAt !== null,
    reyes: rules.reyes,
    today: rules.today,
    daysLeft: daysUntil(rules.reyes, rules.today),
    maxPriceCents: rules.maxPriceCents,
    drawId: settings.drawnAt,
    wishes: gifts.map((g) => toWish(g, rules)),
    errands: errands
      .map((e): ErrandView => {
        const lastDay = buyBy(rules.reyes, e.shippingDays ?? 0);
        const urgency = lastDay < rules.today ? "overdue" : lastDay <= addDays(rules.today, 3) ? "soon" : "calm";
        return {
          id: e.id,
          title: e.title,
          priceCents: e.priceCents,
          url: e.url,
          shop: e.url ? shopName(e.url) : "",
          place: e.place,
          ownerName: e.ownerName,
          buyBy: lastDay,
          urgency,
          bought: e.bought,
        };
      })
      .sort((a, b) => a.buyBy.localeCompare(b.buyBy)),
  };
}

/** Number of wishes that can go into the draw today. */
export function readyCount(wishes: { status: GiftStatus; priceCents: number }[]): number {
  return drawPool(wishes).length;
}

// The admin screen

export type AdminPerson = {
  id: string;
  token: string;
  name: string;
  isChild: boolean;
  budgetCents: number;
  /** none: no wishes. writing: has wishes. sent: sealed the letter. */
  letter: "none" | "writing" | "sent";
  wishes: number;
  ready: number;
  /** After the draw. */
  receives: number;
  spendsCents: number;
  toBuy: number;
  bought: number;
};

export type AdminData = {
  rules: Rules;
  manualMax: boolean;
  drawn: boolean;
  people: AdminPerson[];
  /** People who do not have 2 gifts ready yet. The draw waits for them. */
  waitingFor: string[];
  /** Other reasons the draw cannot run now, for example the budgets. */
  blockers: string[];
  /** Things the admin should know. They do not stop the draw. */
  notes: string[];
  /** After the draw: how fair it is, from 0 to 100. */
  fairness: Fairness | null;
  /** Who buys what. The screen hides it until the admin asks. */
  secret: { buyer: string; owner: string; title: string; priceCents: number; bought: boolean }[];
};

type DrawInput = {
  people: Person[];
  pools: Map<string, (Gift & { status: GiftStatus })[]>;
};

function drawInput(people: Person[], gifts: Gift[], rules: Rules): DrawInput {
  const pools = new Map<string, (Gift & { status: GiftStatus })[]>();
  for (const person of people) {
    const mine = gifts.filter((g) => g.personId === person.id).map((g) => ({ ...g, status: giftStatus(g, rules) }));
    pools.set(person.id, drawPool(mine));
  }
  return { people, pools };
}

/** Runs the draw on the current data. It does not save the result. */
export function computeDraw(people: Person[], gifts: Gift[], rules: Rules, rng?: () => number): AllocResult {
  const { pools } = drawInput(people, gifts, rules);
  return allocate(
    people.map((p) => ({ id: p.id, name: p.name, budget: p.budgetCents, isChild: p.isChild })),
    [...pools.values()].flat().map((g) => ({ id: g.id, ownerId: g.personId, price: g.priceCents })),
    { min: MIN_GIFTS, max: MAX_GIFTS, money: euros, rng },
  );
}

/** `withSecret` adds who buys what. Leave it off unless the admin asked to see it. */
export async function loadAdmin(withSecret = false): Promise<AdminData> {
  const [settings, people, gifts] = await Promise.all([getSettings(), listPeople(), listGifts()]);
  const rules = rulesFor(settings, people);
  const drawn = settings.drawnAt !== null;
  const { pools } = drawInput(people, gifts, rules);
  const nameOf = new Map(people.map((p) => [p.id, p.name]));

  const view: AdminPerson[] = people.map((person) => {
    const mine = gifts.filter((g) => g.personId === person.id);
    const buys = gifts.filter((g) => g.buyerId === person.id);
    return {
      id: person.id,
      token: person.token,
      name: person.name,
      isChild: person.isChild,
      budgetCents: person.budgetCents,
      letter: person.sentAt ? "sent" : mine.length > 0 ? "writing" : "none",
      wishes: mine.length,
      ready: pools.get(person.id)!.length,
      receives: mine.filter((g) => g.buyerId).length,
      spendsCents: buys.reduce((total, g) => total + g.priceCents, 0),
      toBuy: buys.length,
      bought: buys.filter((g) => g.bought).length,
    };
  });

  const blockers: string[] = [];
  const notes: string[] = [];
  const waitingFor = drawn ? [] : view.filter((p) => p.ready < MIN_GIFTS).map((p) => p.name);
  if (!drawn && people.length > 0 && waitingFor.length === 0) {
    // A dry run gives the same answer the real draw would give for these data.
    const dryRun = computeDraw(people, gifts, rules);
    if (!dryRun.ok) blockers.push(...dryRun.problems);
    for (const p of view) {
      if (p.ready >= MIN_GIFTS && p.ready < WISHLIST_GOAL) {
        notes.push(`${p.name} tiene ${p.ready} regalos listos. Con ${WISHLIST_GOAL} habría más sorpresa.`);
      }
    }
  }

  return {
    rules,
    manualMax: settings.maxPriceCents !== null,
    drawn,
    people: view,
    waitingFor,
    blockers,
    notes,
    fairness: drawn ? fairness(view) : null,
    secret: gifts
      .filter((g) => withSecret && g.buyerId)
      .map((g) => ({
        buyer: nameOf.get(g.buyerId!) ?? "",
        owner: nameOf.get(g.personId) ?? "",
        title: g.title,
        priceCents: g.priceCents,
        bought: g.bought,
      }))
      .sort((a, b) => a.buyer.localeCompare(b.buyer) || a.owner.localeCompare(b.owner)),
  };
}
