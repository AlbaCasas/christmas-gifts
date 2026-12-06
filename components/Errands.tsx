"use client";

/**
 * After the draw: what this person buys. It reads like a short shopping list.
 *
 * Each recipient starts as a sealed fold, so each name is its own small surprise.
 * An open gift is two lines: the gift with its price, and who it is for.
 * Only one gift at a time shows where to buy it: the next one to buy, or the
 * one the person taps. A bought gift gets a tick and a line through it.
 */
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { burstFrom, buzz, sound } from "@/lib/fx";
import { euros, shortDay } from "@/lib/format";
import type { ErrandView } from "@/lib/view";
import { TickBox } from "./Controls";
import { ArrowRight, SealCrown } from "./icons";

const fold = { type: "spring" as const, stiffness: 300, damping: 30 };

export function Errands({
  errands,
  budgetCents,
  storageKey,
  onToggle,
  onShowLetter,
}: {
  errands: ErrandView[];
  budgetCents: number;
  /** Where this device remembers which folds are open. Changes with each draw. */
  storageKey: string;
  onToggle: (errand: ErrandView) => void;
  onShowLetter: () => void;
}) {
  const total = errands.reduce((sum, e) => sum + e.priceCents, 0);
  const groups = new Map<string, ErrandView[]>();
  for (const errand of errands) {
    groups.set(errand.ownerName, [...(groups.get(errand.ownerName) ?? []), errand]);
  }

  const [opened, setOpened] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    try {
      setOpened(JSON.parse(window.localStorage.getItem(storageKey) ?? "[]"));
    } catch {
      setOpened([]);
    }
  }, [storageKey]);

  // Folds that are already open when the page loads do not play their opening.
  const loaded = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => (loaded.current = true), 400);
    return () => clearTimeout(timer);
  }, []);

  // A fold with a bought gift was opened before, on this or another device.
  const isOpen = (owner: string) => opened.includes(owner) || (groups.get(owner) ?? []).some((e) => e.bought);

  // The one gift that shows its shop: the one the person tapped, or the one with the nearest last day.
  const toBuy = errands.filter((e) => !e.bought && isOpen(e.ownerName));
  const current =
    toBuy.find((e) => e.id === picked) ?? [...toBuy].sort((a, b) => (a.buyBy < b.buyBy ? -1 : a.buyBy > b.buyBy ? 1 : 0))[0];

  // Only the first sealed errand has the ring: one invitation at a time.
  const firstClosed = [...groups.keys()].find((owner) => !isOpen(owner)) ?? null;

  function open(owner: string, element: HTMLElement) {
    const next = [...opened, owner];
    setOpened(next);
    setPicked(groups.get(owner)?.[0]?.id ?? null);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Private mode: the folds close again on the next visit.
    }
    buzz([12, 30, 18]);
    sound.magic();
    burstFrom(element, 22, 0.9);
  }

  return (
    <article className="paper">
      <h2 className="paper-title">Encargos reales</h2>

      {[...groups.entries()].map(([owner, list], index) =>
        isOpen(owner) ? (
          // The fold opens from its top edge, like a sheet of paper.
          <motion.ul
            key={owner}
            aria-label={`Para ${owner}`}
            initial={loaded.current ? { rotateX: -90 } : false}
            animate={{ rotateX: 0 }}
            transition={fold}
            style={{ transformOrigin: "50% 0", transformPerspective: 700 }}
          >
            {list.map((errand) => {
              const isCurrent = current?.id === errand.id;
              return (
                <li key={errand.id} className="errand" data-bought={errand.bought}>
                  <button
                    type="button"
                    className="errand-tick"
                    role="checkbox"
                    aria-checked={errand.bought}
                    aria-label={`Comprado: ${errand.title}`}
                    onClick={() => {
                      if (!errand.bought) {
                        buzz(16);
                        sound.stamp();
                      }
                      onToggle(errand);
                    }}
                  >
                    <TickBox className="tick" />
                  </button>
                  <button
                    type="button"
                    className="errand-main"
                    aria-expanded={isCurrent}
                    disabled={errand.bought}
                    onClick={() => setPicked(errand.id)}
                  >
                    <span className="written">{errand.title}</span>
                    <span className="written num">{euros(errand.priceCents)}</span>
                    <span className="pencil">para {errand.ownerName}</span>
                  </button>
                  <AnimatePresence initial={loaded.current}>
                    {isCurrent && (
                      <motion.p
                        className="pencil errand-go"
                        data-tone={errand.urgency === "calm" ? undefined : "brick"}
                        initial={{ height: 0 }}
                        animate={{ height: 38 }}
                        exit={{ height: 0 }}
                        transition={fold}
                        style={{ minHeight: 0, overflow: "hidden" }}
                      >
                        {errand.url ? (
                          <a className="shop-go" href={errand.url} target="_blank" rel="noopener noreferrer">
                            <span className="dot" aria-hidden="true">
                              <ArrowRight size={16} />
                            </span>
                            Comprar
                          </a>
                        ) : (
                          <span>{errand.place ? `En ${errand.place}` : "Donde quieras"}</span>
                        )}
                        <span>{errand.urgency === "overdue" ? "Cómpralo hoy" : `antes del ${shortDay(errand.buyBy)}`}</span>
                      </motion.p>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </motion.ul>
        ) : (
          <button
            key={owner}
            type="button"
            className="fold-cover"
            aria-label={`Encargo ${index + 1}, sin abrir`}
            onClick={(event) => open(owner, event.currentTarget)}
          >
            <span className="written">
              Encargo {index + 1}
              <span className="pencil">Toca para abrir</span>
            </span>
            <span className="mini-seal" data-hot={owner === firstClosed}>
              <SealCrown />
            </span>
          </button>
        ),
      )}

      <p className="pencil" style={{ marginTop: 38 }}>
        Total: {euros(total)} de {euros(budgetCents)}
      </p>
      <div className="inline-links">
        <button type="button" className="penlink" onClick={onShowLetter}>
          Ver mi carta
        </button>
      </div>
    </article>
  );
}
