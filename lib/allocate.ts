/**
 * The draw.
 *
 * Rules the result always obeys:
 *   1. Each person receives between `min` and `max` gifts from their own list.
 *   2. No person buys their own gift.
 *   3. Children do not buy. People with a budget of 0 do not buy.
 *   4. No buyer spends more than their budget.
 *
 * What the draw tries to do, in this order:
 *   a. Give as many gifts as possible (3 for each person before 2).
 *   b. Make buyers use a similar share of their budgets.
 *   c. Give each person gifts from different buyers, so no buyer knows all of them.
 *   d. Stay random, so nobody can guess which gifts they get.
 *
 * Amounts are integers (cents). This file has no database or framework code.
 */
import { MAX_GIFTS, MIN_GIFTS } from "./config.ts";

export type AllocPerson = { id: string; name: string; budget: number; isChild: boolean };
export type AllocGift = { id: string; ownerId: string; price: number };
export type Assignment = { giftId: string; buyerId: string };

export type AllocResult =
  | { ok: true; assignments: Assignment[] }
  | { ok: false; problems: string[] };

export type AllocOptions = {
  min?: number;
  max?: number;
  /** Number of random attempts. More attempts give a fairer result. */
  trials?: number;
  /** Random source, 0 <= n < 1. Tests pass a seeded one. */
  rng?: () => number;
  /** Formats cents for messages. */
  money?: (cents: number) => string;
};

type Candidate = {
  assignments: Assignment[];
  count: number;
  /** Difference between the largest and the smallest share of budget used. */
  spread: number;
  /** Gifts a person receives from a buyer who already gives them another one. */
  repeats: number;
  moves: number;
};

const EXACT_NODE_LIMIT = 400_000;

export function allocate(
  people: AllocPerson[],
  gifts: AllocGift[],
  options: AllocOptions = {},
): AllocResult {
  const min = options.min ?? MIN_GIFTS;
  const max = options.max ?? MAX_GIFTS;
  const trials = options.trials ?? 400;
  const rng = options.rng ?? Math.random;
  const money = options.money ?? ((cents: number) => `${(cents / 100).toFixed(2)} €`);

  if (people.length < 2) return { ok: false, problems: ["Hacen falta al menos 2 personas."] };

  const buyers = people.filter((p) => !p.isChild && p.budget > 0);
  if (buyers.length === 0) {
    return { ok: false, problems: ["Nadie tiene presupuesto para comprar."] };
  }

  // For each person, the gifts that some other buyer can pay, cheapest first.
  const reachable = new Map<string, AllocGift[]>();
  const problems: string[] = [];
  for (const person of people) {
    const own = gifts.filter((g) => g.ownerId === person.id && g.price > 0);
    const reach = Math.max(0, ...buyers.filter((b) => b.id !== person.id).map((b) => b.budget));
    const list = own.filter((g) => g.price <= reach).sort((a, b) => a.price - b.price);
    reachable.set(person.id, list);

    if (own.length < min) {
      problems.push(
        own.length === 0
          ? `${person.name} no tiene regalos válidos. Necesita al menos ${min}.`
          : `${person.name} tiene ${own.length} regalo válido. Necesita al menos ${min}.`,
      );
    } else if (reach === 0) {
      problems.push(`Nadie puede comprar para ${person.name}. Falta otra persona con presupuesto.`);
    } else if (list.length < min) {
      problems.push(
        `Los regalos de ${person.name} son demasiado caros para los presupuestos de los demás.`,
      );
    }
  }
  if (problems.length > 0) return { ok: false, problems };

  const totalBudget = sum(buyers.map((b) => b.budget));
  const cheapest = people.flatMap((p) => reachable.get(p.id)!.slice(0, min));
  const minCost = sum(cheapest.map((g) => g.price));
  if (minCost > totalBudget) {
    return {
      ok: false,
      problems: [
        `El presupuesto total es ${money(totalBudget)} y ${min} regalos por persona cuestan como mínimo ${money(minCost)}. Sube presupuestos o pide regalos más baratos.`,
      ],
    };
  }

  const perfectCount = sum(people.map((p) => Math.min(max, reachable.get(p.id)!.length)));
  let best: Candidate | null = null;

  for (let t = 0; t < trials; t++) {
    const candidate = trial(people, buyers, reachable, min, max, rng);
    if (!candidate) continue;
    if (!best || isBetter(candidate, best)) best = candidate;
    if (best.count === perfectCount && best.moves === 0 && best.spread <= 0.15 && best.repeats === 0) break;
  }

  if (!best) {
    // The random attempts found nothing. The cheapest selection is the easiest
    // one to fit, so an exhaustive search on it gives the final answer.
    const exact = packExact(cheapest, buyers);
    if (!exact) {
      return {
        ok: false,
        problems: [
          "Con estos presupuestos no hay forma de repartir sin que alguien se pase. Sube algún presupuesto o pide regalos más baratos.",
        ],
      };
    }
    return { ok: true, assignments: exact };
  }

  return { ok: true, assignments: best.assignments };
}

/**
 * One random attempt: pick gifts at random, make the choice cheaper until it
 * fits, then add gifts back while they still fit.
 */
function trial(
  people: AllocPerson[],
  buyers: AllocPerson[],
  reachable: Map<string, AllocGift[]>,
  min: number,
  max: number,
  rng: () => number,
): Candidate | null {
  const chosen = new Map<string, AllocGift[]>();
  for (const person of people) {
    const list = reachable.get(person.id)!;
    chosen.set(person.id, shuffle(list, rng).slice(0, Math.min(max, list.length)));
  }

  let assignments: Assignment[] | null = null;
  let moves = 0;
  for (; ; moves++) {
    assignments = packGreedy([...chosen.values()].flat(), buyers, rng);
    if (assignments) break;
    if (!makeCheaper(people, reachable, chosen, min, rng)) return null;
  }

  // A drop can remove more than was necessary. Try to give gifts back.
  for (let grew = true; grew; ) {
    grew = false;
    for (const person of shuffle(people, rng)) {
      const mine = chosen.get(person.id)!;
      if (mine.length >= max) continue;
      const spare = reachable.get(person.id)!.filter((g) => !mine.includes(g));
      for (const gift of spare) {
        const bigger = [...chosen.values()].flat().concat(gift);
        const fit = packGreedy(bigger, buyers, rng);
        if (fit) {
          chosen.set(person.id, [...mine, gift]);
          assignments = fit;
          grew = true;
          break;
        }
      }
    }
  }

  const selection = [...chosen.values()].flat();
  return {
    assignments,
    count: selection.length,
    spread: spreadOf(assignments, selection, buyers),
    repeats: repeatsOf(assignments, selection),
    moves,
  };
}

/**
 * Makes the selection cheaper by one step. Returns false when nothing is left to try.
 * A swap to a cheaper gift comes before a drop, so the number of gifts stays as high as possible.
 */
function makeCheaper(
  people: AllocPerson[],
  reachable: Map<string, AllocGift[]>,
  chosen: Map<string, AllocGift[]>,
  min: number,
  rng: () => number,
): boolean {
  const swaps: { personId: string; top: AllocGift; cheaper: AllocGift[] }[] = [];
  const drops: { personId: string; top: AllocGift }[] = [];

  for (const person of people) {
    const mine = chosen.get(person.id)!;
    if (mine.length === 0) continue;
    const top = mine.reduce((a, b) => (b.price > a.price ? b : a));
    const cheaper = reachable.get(person.id)!.filter((g) => !mine.includes(g) && g.price < top.price);
    if (cheaper.length > 0) swaps.push({ personId: person.id, top, cheaper });
    if (mine.length > min) drops.push({ personId: person.id, top });
  }

  if (swaps.length > 0) {
    const swap = pick(swaps, rng);
    const mine = chosen.get(swap.personId)!;
    chosen.set(
      swap.personId,
      mine.map((g) => (g === swap.top ? pick(swap.cheaper, rng) : g)),
    );
    return true;
  }

  if (drops.length > 0) {
    // Which drop helps depends on who can buy for whom, so the choice is random.
    // Other attempts try other choices, and the best attempt wins.
    const drop = pick(drops, rng);
    chosen.set(
      drop.personId,
      chosen.get(drop.personId)!.filter((g) => g !== drop.top),
    );
    return true;
  }

  return false;
}

/**
 * Gives each gift to a buyer, most expensive gift first.
 * The first attempt picks the buyer who has used the smallest share of their
 * budget. Later attempts use other orders to find a fit when the first fails.
 */
function packGreedy(
  selection: AllocGift[],
  buyers: AllocPerson[],
  rng: () => number,
): Assignment[] | null {
  if (sum(selection.map((g) => g.price)) > sum(buyers.map((b) => b.budget))) return null;

  for (let attempt = 0; attempt < 6; attempt++) {
    const left = new Map(buyers.map((b) => [b.id, b.budget]));
    const order = shuffle(selection, rng).sort((a, b) => b.price - a.price);
    const out: Assignment[] = [];
    // How many gifts each buyer already gives to each person, as "buyer>owner".
    const gives = new Map<string, number>();
    let fits = true;

    for (const gift of order) {
      const able = buyers.filter((b) => b.id !== gift.ownerId && left.get(b.id)! >= gift.price);
      if (able.length === 0) {
        fits = false;
        break;
      }
      let buyer: AllocPerson;
      if (attempt === 0) {
        // The buyer with most budget left, with a push away from buyers who
        // already give this person a gift.
        buyer = bestBy(
          able,
          (b) => left.get(b.id)! / b.budget - 0.3 * (gives.get(`${b.id}>${gift.ownerId}`) ?? 0),
          rng,
        );
      } else if (attempt === 1) {
        buyer = bestBy(able, (b) => left.get(b.id)!, rng);
      } else {
        buyer = pick(able, rng);
      }
      left.set(buyer.id, left.get(buyer.id)! - gift.price);
      gives.set(`${buyer.id}>${gift.ownerId}`, (gives.get(`${buyer.id}>${gift.ownerId}`) ?? 0) + 1);
      out.push({ giftId: gift.id, buyerId: buyer.id });
    }

    if (fits) return out;
  }
  return null;
}

/**
 * Exhaustive search. Returns an assignment if one exists.
 * Returns null if none exists, or if the search is too large to finish.
 */
export function packExact(selection: AllocGift[], buyers: AllocPerson[]): Assignment[] | null {
  const order = [...selection].sort((a, b) => b.price - a.price);
  const left = buyers.map((b) => b.budget);
  const owed = order.map((_, i) => sum(order.slice(i).map((g) => g.price)));
  const out: Assignment[] = [];
  let nodes = 0;

  const place = (i: number): boolean => {
    if (i === order.length) return true;
    if (++nodes > EXACT_NODE_LIMIT) return false;
    if (owed[i] > sum(left)) return false;

    const gift = order[i];
    // Two buyers with the same money left are interchangeable for this gift,
    // unless one of them owns a gift that is still waiting.
    const seen = new Set<string>();
    for (let b = 0; b < buyers.length; b++) {
      if (buyers[b].id === gift.ownerId || left[b] < gift.price) continue;
      const ownsLater = order.slice(i + 1).some((g) => g.ownerId === buyers[b].id);
      const key = ownsLater ? `id:${buyers[b].id}` : `left:${left[b]}`;
      if (seen.has(key)) continue;
      seen.add(key);

      left[b] -= gift.price;
      out.push({ giftId: gift.id, buyerId: buyers[b].id });
      if (place(i + 1)) return true;
      out.pop();
      left[b] += gift.price;
    }
    return false;
  };

  return place(0) ? out : null;
}

function isBetter(a: Candidate, b: Candidate): boolean {
  if (a.count !== b.count) return a.count > b.count;
  // Budget shares within 10 points count as equally fair. This keeps the result random.
  const fairA = Math.round(a.spread * 10);
  const fairB = Math.round(b.spread * 10);
  if (fairA !== fairB) return fairA < fairB;
  if (a.repeats !== b.repeats) return a.repeats < b.repeats;
  return a.moves < b.moves;
}

function repeatsOf(assignments: Assignment[], selection: AllocGift[]): number {
  const owner = new Map(selection.map((g) => [g.id, g.ownerId]));
  const pairs = new Set(assignments.map((a) => `${a.buyerId}>${owner.get(a.giftId)}`));
  return assignments.length - pairs.size;
}

/** Difference between the buyer who used the largest share of their budget and the smallest. */
function spreadOf(assignments: Assignment[], selection: AllocGift[], buyers: AllocPerson[]): number {
  const price = new Map(selection.map((g) => [g.id, g.price]));
  const spent = new Map(buyers.map((b) => [b.id, 0]));
  for (const a of assignments) spent.set(a.buyerId, spent.get(a.buyerId)! + price.get(a.giftId)!);
  const shares = buyers.map((b) => spent.get(b.id)! / b.budget);
  return Math.max(...shares) - Math.min(...shares);
}

function sum(values: number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

function pick<T>(list: T[], rng: () => number): T {
  return list[Math.floor(rng() * list.length)];
}

function shuffle<T>(list: T[], rng: () => number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** The item with the highest score. Ties are broken at random. */
function bestBy<T>(list: T[], score: (item: T) => number, rng: () => number): T {
  let top = -Infinity;
  let winners: T[] = [];
  for (const item of list) {
    const s = score(item);
    if (s > top + 1e-9) {
      top = s;
      winners = [item];
    } else if (Math.abs(s - top) <= 1e-9) {
      winners.push(item);
    }
  }
  return pick(winners, rng);
}
