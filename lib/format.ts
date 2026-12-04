/** Text formats. Safe for server and browser code. */
import type { Day } from "./rules.ts";

/** 3800 -> "38 €", 3999 -> "39,99 €". */
export function euros(cents: number): string {
  const whole = cents % 100 === 0;
  const amount = (cents / 100).toFixed(whole ? 0 : 2).replace(".", ",");
  return `${amount} €`;
}

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "2026-12-14" -> "14 de diciembre". */
export function longDay(day: Day): string {
  const [, month, date] = day.split("-").map(Number);
  return `${date} de ${MONTHS[month - 1]}`;
}

/** "2026-12-14" -> "14 dic". */
export function shortDay(day: Day): string {
  const [, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS[month - 1].slice(0, 3)}`;
}

/** ["Ana", "Luis", "Paco"] -> "Ana, Luis y Paco". */
export function listNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

/** 1 -> "1 regalo", 3 -> "3 regalos". */
export function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
