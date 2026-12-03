"use client";

/**
 * After the draw: what this person buys.
 * Each recipient starts as a sealed fold. The person opens them one by one,
 * so each name is its own small surprise. A bought gift gets a rubber stamp.
 */
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { burstFrom, buzz, sound } from "@/lib/fx";
import { count, euros, longDay } from "@/lib/format";
import type { ErrandView } from "@/lib/view";
import { TickBox } from "./Controls";
import { External, SealCrown } from "./icons";

function toneFor(errand: ErrandView): "amber" | "brick" | undefined {
  return errand.urgency === "overdue" ? "brick" : errand.urgency === "soon" ? "amber" : undefined;
}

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
  useEffect(() => {
    try {
      setOpened(JSON.parse(window.localStorage.getItem(storageKey) ?? "[]"));
    } catch {
      setOpened([]);
    }
  }, [storageKey]);

  // Only the first sealed errand pulses: one invitation at a time.
  const firstClosed =
    [...groups.entries()].find(([owner, list]) => !opened.includes(owner) && !list.some((e) => e.bought))?.[0] ?? null;

  function open(owner: string, element: HTMLElement) {
    const next = [...opened, owner];
    setOpened(next);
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
    <motion.article
      className="paper"
      initial={{ y: 90, opacity: 0, rotate: 3 }}
      animate={{ y: 0, opacity: 1, rotate: 0.5 }}
      transition={{ type: "spring", stiffness: 120, damping: 17, delay: 0.1 }}
    >
      <h2 className="paper-title">Encargos reales</h2>
      <p className="pencil">
        Guarda el secreto. Gastas {euros(total)} de {euros(budgetCents)}.
      </p>

      {[...groups.entries()].map(([owner, list], index) => {
        // A fold with a bought gift was opened before, on this or another device.
        const isOpen = opened.includes(owner) || list.some((e) => e.bought);
        return (
          <section key={owner} aria-label={isOpen ? `Para ${owner}` : `Encargo ${index + 1}, sin abrir`}>
            <AnimatePresence mode="wait" initial={false}>
              {isOpen ? (
                <motion.div
                  key="open"
                  initial={{ opacity: 0, rotateX: -70 }}
                  animate={{ opacity: 1, rotateX: 0 }}
                  transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
                  style={{ transformOrigin: "50% 0", transformPerspective: 700 }}
                >
                  <h3 className="written" style={{ fontWeight: 700, fontSize: 24 }}>
                    Para {owner}
                  </h3>
                  <ul>
                    {list.map((errand) => {
                      return (
                        <li key={errand.id} className="errand" data-bought={errand.bought}>
                          <button
                            type="button"
                            className="errand-main"
                            role="checkbox"
                            aria-checked={errand.bought}
                            onClick={() => {
                              if (!errand.bought) {
                                buzz(16);
                                sound.stamp();
                              }
                              onToggle(errand);
                            }}
                          >
                            <TickBox className="tick" />
                            <span className="written">{errand.title}</span>
                            <span className="written num">{euros(errand.priceCents)}</span>
                          </button>
                          {errand.bought ? (
                            <p className="pencil">&nbsp;</p>
                          ) : (
                            <p className="pencil" data-tone={toneFor(errand)}>
                              {errand.urgency === "overdue" ? "Va tarde. Cómpralo hoy en " : "Cómpralo en "}
                              {errand.url ? (
                                <a className="shop-link" href={errand.url} target="_blank" rel="noopener noreferrer">
                                  {errand.shop}
                                  <External size={14} />
                                </a>
                              ) : (
                                "la tienda"
                              )}
                              {errand.urgency === "overdue" ? " con envío rápido." : ` hasta el ${longDay(errand.buyBy)}.`}
                            </p>
                          )}
                          <AnimatePresence>
                            {errand.bought && (
                              <motion.span
                                className="rubber"
                                initial={{ scale: 2.4, opacity: 0, rotate: -22 }}
                                animate={{ scale: 1, opacity: 0.88, rotate: -7 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.22, ease: [0.3, 1.3, 0.6, 1] }}
                              >
                                Comprado
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </li>
                      );
                    })}
                  </ul>
                </motion.div>
              ) : (
                <motion.button
                  key="closed"
                  type="button"
                  className="fold-cover"
                  onClick={(event) => open(owner, event.currentTarget)}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.15 }}
                >
                  <span className="written">
                    Encargo {index + 1}
                    <span className="pencil">{count(list.length, "regalo", "regalos")}. Toca para abrir.</span>
                  </span>
                  <span className="mini-seal" data-hot={owner === firstClosed}>
                    <SealCrown />
                  </span>
                </motion.button>
              )}
            </AnimatePresence>
          </section>
        );
      })}

      <div className="inline-links" style={{ marginTop: 38 }}>
        <button type="button" className="penlink" onClick={onShowLetter}>
          Ver mi carta
        </button>
      </div>
    </motion.article>
  );
}
