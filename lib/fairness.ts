/**
 * How fair a draw is, as a number from 0 to 100.
 *
 * A draw is fair when every person spends the same part of their own budget,
 * and every person gets the same number of gifts. The money counts more than
 * the number of gifts: 70 points and 30 points.
 */

export type FairPerson = {
  isChild: boolean;
  budgetCents: number;
  spendsCents: number;
  receives: number;
};

export type Fairness = {
  /** 0 to 100. 100 is the fairest draw. */
  score: number;
  word: "Muy justo" | "Justo" | "Regular" | "Poco justo";
  /** The smallest and the largest part of a budget that one person spends, in percent. */
  spendMin: number;
  spendMax: number;
  /** The smallest and the largest number of gifts that one person gets. */
  receiveMin: number;
  receiveMax: number;
};

export function fairness(people: FairPerson[]): Fairness | null {
  if (people.length === 0) return null;

  // Children do not buy. A person with no budget cannot spend a part of it.
  const parts = people.filter((p) => !p.isChild && p.budgetCents > 0).map((p) => p.spendsCents / p.budgetCents);
  const spendMin = parts.length > 0 ? Math.min(...parts) : 0;
  const spendMax = parts.length > 0 ? Math.max(...parts) : 0;
  const spendGap = Math.min(1, spendMax - spendMin);

  const gifts = people.map((p) => p.receives);
  const receiveMin = Math.min(...gifts);
  const receiveMax = Math.max(...gifts);
  const receiveGap = receiveMax > 0 ? (receiveMax - receiveMin) / receiveMax : 0;

  const score = Math.max(0, Math.min(100, Math.round(100 * (1 - 0.7 * spendGap - 0.3 * receiveGap))));
  const word = score >= 85 ? "Muy justo" : score >= 70 ? "Justo" : score >= 50 ? "Regular" : "Poco justo";

  return {
    score,
    word,
    spendMin: Math.round(spendMin * 100),
    spendMax: Math.round(spendMax * 100),
    receiveMin,
    receiveMax,
  };
}
