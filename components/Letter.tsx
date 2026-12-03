"use client";

/**
 * The letter to the Kings.
 *
 * The sheet is quiet: a title, the wishes, and one line to add a wish.
 * A wish that is ready shows a gold star and nothing else. A wish that
 * needs something says so in one short line, and a tap opens it.
 *
 * To add a wish, the person answers one question at a time on a small note:
 * what, how much, where, how long. Nothing else is on screen.
 */
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { MIN_GIFTS, SHIPPING_OPTIONS, WISHLIST_GOAL } from "@/lib/config";
import { buzz, sound } from "@/lib/fx";
import { euros, longDay } from "@/lib/format";
import { buyBy, isLate, parseLink, parsePrice, type Day } from "@/lib/rules";
import type { WishView } from "@/lib/view";
import { Note, SealSmall } from "./Controls";
import { ArrowRight, Check, Plus, WishStar } from "./icons";
import { HoldToSend } from "./Rituals";

type Tone = "action" | "amber" | "brick";

/** What a wish still needs, in one short line. A wish that is ready needs no words. */
function noteFor(wish: WishView, maxPriceCents: number): { text: string; tone: Tone } | null {
  switch (wish.status) {
    case "incomplete":
      return { text: "Toca para decir dónde lo venden", tone: "action" };
    case "late":
      return { text: "No llega a tiempo. Toca aquí", tone: "brick" };
    case "pricey":
      return { text: `Supera el máximo de ${euros(maxPriceCents)}`, tone: "amber" };
    default:
      return null;
  }
}

/** False on the first render, true after. Stops the entry animations when the page opens. */
function useSettled(): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => setSettled(true), []);
  return settled;
}

export function Letter({
  name,
  wishes,
  ready,
  maxPriceCents,
  onNew,
  onOpen,
  onSeal,
  onFlown,
}: {
  name: string;
  wishes: WishView[];
  ready: number;
  maxPriceCents: number;
  /** The person wants to add a wish. */
  onNew: () => void;
  onOpen: (wish: WishView) => void;
  /** The seal is set on the envelope: save the letter as sent. */
  onSeal: () => void;
  /** The envelope reached the star: show the next scene. */
  onFlown: () => void;
}) {
  const settled = useSettled();
  const missing = MIN_GIFTS - ready;
  const gold = wishes.filter((w) => w.status === "ok").length;

  // Two wishes can have the same name. The key stays the same when the saved
  // wish replaces the one shown at once, so the line is not written twice.
  const seen = new Map<string, number>();
  const rows = wishes.map((wish) => {
    const base = `${wish.title}|${wish.priceCents}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return { wish, key: `${base}|${n}` };
  });

  return (
    <>
      <div className="fades">
        <motion.article
          className="paper"
          initial={{ y: 90, opacity: 0, rotate: -4 }}
          animate={{ y: 0, opacity: 1, rotate: -0.6 }}
          transition={{ type: "spring", stiffness: 120, damping: 17, delay: 0.1 }}
          aria-label={`Tu carta. ${gold} de ${wishes.length} regalos listos.`}
        >
          <h2 className="paper-title" style={{ fontSize: "clamp(22px, 6.4vw, 28px)" }}>
            Queridos Reyes Magos:
          </h2>

          <ol>
            <AnimatePresence initial={false}>
              {rows.map(({ wish, key }) => {
                const note = noteFor(wish, maxPriceCents);
                const on = wish.status === "ok";
                return (
                  <motion.li
                    key={key}
                    className="line"
                    data-wish={wish.id}
                    layout="position"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.3 }}
                  >
                    <AnimatePresence initial={false}>
                      {on && (
                        <motion.span
                          className="sticker"
                          initial={settled ? { scale: 0, rotate: -120 } : false}
                          animate={{ scale: 1, rotate: -8 }}
                          exit={{ scale: 0 }}
                          transition={{ type: "spring", stiffness: 380, damping: 12, delay: settled ? 0.5 : 0 }}
                        >
                          <WishStar on size={28} />
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <button type="button" className="line-main" onClick={() => onOpen(wish)}>
                      {/* A new line appears from left to right, as if a pen wrote it. */}
                      <motion.span
                        className="written"
                        initial={settled ? { clipPath: "inset(0 100% 0 0)" } : false}
                        animate={{ clipPath: "inset(0 0% 0 0)" }}
                        transition={{ duration: 0.6, ease: [0.3, 0, 0.3, 1] }}
                      >
                        {wish.title}
                      </motion.span>
                      <motion.span
                        className="written num"
                        initial={settled ? { opacity: 0 } : false}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.5, duration: 0.25 }}
                      >
                        {euros(wish.priceCents)}
                      </motion.span>
                      {note && (
                        <span className="pencil" data-tone={note.tone}>
                          {note.text}
                        </span>
                      )}
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ol>

          {/* The one thing to do on this sheet. */}
          <button type="button" className="add-line" data-hot={wishes.length === 0} onClick={onNew}>
            <span className="ink-dot" aria-hidden="true">
              <Plus size={20} />
            </span>
            <span className="written">{wishes.length === 0 ? "Escribe tu primer regalo" : "Añadir otro regalo"}</span>
            {wishes.length < WISHLIST_GOAL && <span className="pencil">Pide {WISHLIST_GOAL} o más. Te traerán 2 o 3.</span>}
          </button>

          <p className="signature">
            Con cariño,
            <br />
            <b>{name}</b>
          </p>
        </motion.article>
      </div>

      <AnimatePresence>
        {wishes.length > 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.4, y: -30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ type: "spring", stiffness: 260, damping: 18, delay: settled ? 0 : 0.5 }}
          >
            <HoldToSend
              label="Mantén pulsado el sobre para enviar"
              waiting={
                missing === 1
                  ? "Te falta 1 regalo con tienda para poder enviarla"
                  : `Te faltan ${Math.max(1, missing)} regalos con tienda para poder enviarla`
              }
              disabled={missing > 0}
              hot
              onSeal={onSeal}
              onFlown={onFlown}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ---------- One question at a time ----------

type Step = "what" | "price" | "where" | "when";
const QUESTIONS: Record<Step, string> = {
  what: "¿Qué te gustaría?",
  price: "¿Cuánto cuesta?",
  where: "¿Dónde lo venden?",
  when: "¿Cuánto tarda en llegar?",
};

function Stamps({
  reyes,
  today,
  days,
  onPick,
}: {
  reyes: Day;
  today: Day;
  days: number | null;
  onPick: (days: number) => void;
}) {
  return (
    <div className="stamps" role="radiogroup" aria-label="Cuánto tarda en llegar">
      {SHIPPING_OPTIONS.map((option, i) => {
        const tooLate = isLate(reyes, option.days, today);
        return (
          // The outer element comes in. The stamp itself tilts when chosen (CSS).
          <motion.div
            key={option.days}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 + i * 0.05, duration: 0.3 }}
          >
            <label className="stamp" data-late={tooLate}>
              <input
                type="radio"
                name="shipping"
                value={option.days}
                checked={days === option.days}
                onChange={() => {
                  buzz(10);
                  sound.tick();
                  onPick(option.days);
                }}
              />
              <span className="stamp-face">
                {option.label}
                {tooLate && <small>no llega</small>}
              </span>
            </label>
          </motion.div>
        );
      })}
    </div>
  );
}

function arrival(reyes: Day, today: Day, days: number | null): { text: string; tone?: "brick" | "pine" } {
  if (days === null) return { text: " " };
  if (isLate(reyes, days, today)) return { text: "No llega antes de Reyes. Prueba con otra tienda.", tone: "brick" };
  return { text: `Llega a tiempo si se compra hasta el ${longDay(buyBy(reyes, days))}.`, tone: "pine" };
}

/** A new wish, in four small questions. The third and fourth can wait. */
export function WishFlow({
  open,
  reyes,
  today,
  maxPriceCents,
  onClose,
  onDone,
}: {
  open: boolean;
  reyes: Day;
  today: Day;
  maxPriceCents: number;
  onClose: () => void;
  onDone: (title: string, price: string, link?: string, days?: number) => void;
}) {
  const [step, setStep] = useState<Step>("what");
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [link, setLink] = useState("");
  const [days, setDays] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canPaste, setCanPaste] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setStep("what");
    setTitle("");
    setPrice("");
    setLink("");
    setDays(null);
    setError(null);
    setCanPaste(typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function");
  }, [open]);

  // Each question starts with the cursor on its line.
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open, step]);

  const cents = parsePrice(price);
  const over = cents !== null && maxPriceCents > 0 && cents > maxPriceCents;

  function go(next: Step) {
    buzz(6);
    setError(null);
    setStep(next);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (step === "what") {
      if (title.trim().length < 2) return setError("Escribe qué regalo es.");
      return go("price");
    }
    if (step === "price") {
      if (cents === null || cents <= 0) return setError("Escribe el precio en euros. Por ejemplo: 25");
      return go("where");
    }
    if (step === "where") {
      if (!parseLink(link)) return setError("Ese enlace no parece de una tienda. Cópialo de la página del producto.");
      return go("when");
    }
    if (days === null) return setError("Toca un sello.");
    onDone(title, price, link, days);
  }

  async function paste() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) {
        setLink(text);
        setError(null);
      }
    } catch {
      setCanPaste(false);
    }
  }

  const back: Record<Step, Step | null> = { what: null, price: "what", where: "price", when: "where" };
  const when = arrival(reyes, today, days);
  const hint: { text: string; tone?: "brick" | "amber" | "pine" } = error
    ? { text: error, tone: "brick" }
    : step === "price" && over
      ? { text: `El máximo por regalo es ${euros(maxPriceCents)}. Puedes añadirlo igual.`, tone: "amber" }
      : step === "when"
        ? when
        : { text: " " };

  return (
    <Note open={open} title={QUESTIONS[step]} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {step !== "what" && (
          <p className="pencil">
            {title.trim()}
            {step !== "price" && cents ? `, ${euros(cents)}` : ""}
          </p>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 26 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -26 }}
            transition={{ duration: 0.2 }}
          >
            {step === "what" && (
              <input
                ref={field}
                id="wish-title"
                className="hand-input"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setError(null);
                }}
                placeholder="Unas zapatillas, un libro…"
                aria-label={QUESTIONS.what}
                maxLength={80}
                enterKeyHint="next"
                autoComplete="off"
              />
            )}

            {step === "price" && (
              <div className="field-row" style={{ gridTemplateColumns: "110px auto", justifyContent: "start" }}>
                <input
                  ref={field}
                  id="wish-price"
                  className="hand-input num"
                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value);
                    setError(null);
                  }}
                  placeholder="25"
                  aria-label="Precio en euros"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autoComplete="off"
                />
                <span className="written" aria-hidden="true">
                  euros
                </span>
              </div>
            )}

            {step === "where" && (
              <div className="field-row">
                <input
                  ref={field}
                  id="wish-link"
                  className="hand-input"
                  value={link}
                  onChange={(e) => {
                    setLink(e.target.value);
                    setError(null);
                  }}
                  placeholder="Pega aquí el enlace"
                  aria-label="Enlace de la tienda"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="off"
                  enterKeyHint="next"
                />
                {canPaste && (
                  <button type="button" className="penlink" style={{ minHeight: 38 }} onClick={paste}>
                    Pegar
                  </button>
                )}
              </div>
            )}

            {step === "when" && (
              <Stamps
                reyes={reyes}
                today={today}
                days={days}
                onPick={(picked) => {
                  setDays(picked);
                  setError(null);
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>

        <p className="pencil" role="status" data-tone={hint.tone}>
          {hint.text}
        </p>

        <div className="note-actions">
          {step === "where" ? (
            <button type="button" className="penlink" onClick={() => onDone(title, price)}>
              Lo pongo luego
            </button>
          ) : back[step] ? (
            <button type="button" className="penlink" onClick={() => go(back[step]!)}>
              Atrás
            </button>
          ) : (
            <span />
          )}
          <SealSmall type="submit" icon={step === "when" ? <Check size={24} /> : <ArrowRight size={24} />}>
            {step === "when" ? "Añadir a la carta" : "Siguiente"}
          </SealSmall>
        </div>
      </form>
    </Note>
  );
}

/** Opens when the person taps a wish that is already on the letter. */
export function ShopNote({
  wish,
  reyes,
  today,
  locked,
  onClose,
  onSave,
  onRemove,
}: {
  wish: WishView | null;
  reyes: Day;
  today: Day;
  locked: boolean;
  onClose: () => void;
  onSave: (wish: WishView, link: string, days: number) => void;
  onRemove: (wish: WishView) => void;
}) {
  const [link, setLink] = useState("");
  const [days, setDays] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canPaste, setCanPaste] = useState(false);
  // Keeps the last wish on screen while the note leaves.
  const [shown, setShown] = useState<WishView | null>(wish);

  useEffect(() => {
    if (!wish) return;
    setShown(wish);
    setLink(wish.url ?? "");
    setDays(wish.shippingDays);
    setError(null);
    setCanPaste(typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function");
  }, [wish]);

  async function paste() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) {
        setLink(text);
        setError(null);
      }
    } catch {
      setCanPaste(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!shown) return;
    if (!parseLink(link)) {
      setError("Ese enlace no parece de una tienda. Cópialo de la página del producto.");
      return;
    }
    if (days === null) {
      setError("Toca un sello: cuánto tarda en llegar.");
      return;
    }
    onSave(shown, link, days);
  }

  const linkOk = parseLink(link) !== null;
  const when = arrival(reyes, today, days);

  return (
    <Note open={wish !== null} title={shown ? `${shown.title}, ${euros(shown.priceCents)}` : ""} onClose={onClose}>
      {shown && locked && <p className="pencil">{shown.shop || "Sin tienda"}</p>}
      {shown && !locked && (
        <form onSubmit={save} noValidate>
          <label className="note-question" htmlFor="wish-link">
            ¿Dónde lo venden?
          </label>
          <div className="field-row">
            <input
              id="wish-link"
              className="hand-input"
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setError(null);
              }}
              placeholder="Pega aquí el enlace"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
            />
            {canPaste && (
              <button type="button" className="penlink" style={{ minHeight: 38 }} onClick={paste}>
                Pegar
              </button>
            )}
          </div>

          {/* The second question appears when the first one has an answer. */}
          <AnimatePresence initial={false}>
            {(linkOk || days !== null) && (
              <motion.fieldset
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
                style={{ overflow: "hidden" }}
              >
                <legend className="note-question">¿Cuánto tarda en llegar?</legend>
                <Stamps
                  reyes={reyes}
                  today={today}
                  days={days}
                  onPick={(picked) => {
                    setDays(picked);
                    setError(null);
                  }}
                />
              </motion.fieldset>
            )}
          </AnimatePresence>

          <p className="pencil" role="status" data-tone={error ? "brick" : when.tone}>
            {error ?? when.text}
          </p>

          <div className="note-actions">
            <button type="button" className="penlink" data-tone="danger" onClick={() => onRemove(shown)}>
              Tachar de la carta
            </button>
            <SealSmall type="submit" icon={<Check size={24} />}>
              Guardar
            </SealSmall>
          </div>
        </form>
      )}
    </Note>
  );
}
