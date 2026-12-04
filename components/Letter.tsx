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
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { MIN_GIFTS, SHIPPING_OPTIONS, WISHLIST_GOAL } from "@/lib/config";
import { buzz, sound } from "@/lib/fx";
import { euros, longDay } from "@/lib/format";
import { buyBy, isLate, parseLink, parsePrice, type Day } from "@/lib/rules";
import type { WishView } from "@/lib/view";
import { Note, SealSmall, TickBox } from "./Controls";
import { ArrowRight, Check, Plus, WishStar } from "./icons";
import { HoldToSend } from "./Rituals";

/** What a wish still needs, in one short line. A wish that is ready needs no words. */
function noteFor(wish: WishView, maxPriceCents: number): string | null {
  switch (wish.status) {
    case "incomplete":
      return "Toca para decir dónde lo venden";
    case "late":
      return "No llega a tiempo. Toca aquí";
    case "pricey":
      return `Supera el máximo de ${euros(maxPriceCents)}`;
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
        <article
          className="paper"
          aria-label={`Tu carta. ${gold} de ${wishes.length} regalos listos.`}
        >
          <h2 className="paper-title" style={{ fontSize: "clamp(22px, 6.4vw, 28px)" }}>
            Queridos Reyes Magos:
          </h2>

          <ol>
            <AnimatePresence initial={false}>
              {rows.map(({ wish, key }) => {
                const note = noteFor(wish, maxPriceCents);
                return (
                  <motion.li
                    key={key}
                    className="line"
                    data-wish={wish.id}
                    layout="position"
                    exit={{ height: 0 }}
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    style={{ overflowY: "clip" }}
                  >
                    <AnimatePresence initial={false}>
                      {wish.status === "ok" && (
                        <motion.span
                          className="sticker"
                          initial={settled ? { scale: 0, rotate: -90 } : false}
                          animate={{ scale: 1, rotate: 0 }}
                          exit={{ scale: 0 }}
                          transition={{ type: "spring", stiffness: 380, damping: 14, delay: settled ? 0.5 : 0 }}
                        >
                          <WishStar size={26} />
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
                        <span className="pencil" data-tone="action">
                          {note}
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
            <span className="dot" aria-hidden="true">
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
        </article>
      </div>

      {/* The envelope comes when the letter can be sent. Before that, each wish says what it needs. */}
      <AnimatePresence initial={false}>
        {missing <= 0 && (
          <motion.div
            key="send"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 22, delay: 0.3 }}
          >
            <HoldToSend
              label="Mantén pulsado para enviar"
              hot
              lines={wishes.map((w) => w.title)}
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
const BEFORE: Record<Step, Step | null> = { what: null, price: "what", where: "price", when: "where" };
const BAD_LINK = "Ese enlace no parece de una tienda. Cópialo de la página del producto.";

/** How long the gift takes to arrive: a short list, one tick. */
function Choices({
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
    <div className="choices" role="radiogroup" aria-label={QUESTIONS.when}>
      {SHIPPING_OPTIONS.map((option) => {
        const tooLate = isLate(reyes, option.days, today);
        const on = days === option.days;
        return (
          <button
            key={option.days}
            type="button"
            className="choice"
            role="radio"
            aria-checked={on}
            data-on={on}
            data-late={tooLate}
            onClick={() => {
              buzz(10);
              sound.tick();
              onPick(option.days);
            }}
          >
            <TickBox className="tick" />
            <span>{option.label}</span>
            {tooLate && <small>no llega</small>}
          </button>
        );
      })}
    </div>
  );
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
  const finishing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The questions move like a strip of film: forward to the left, back to the right.
  const [dir, setDir] = useState(1);
  // The note takes the height of the question it shows.
  const [paneHeight, setPaneHeight] = useState<number | null>(null);
  const watcher = useRef<ResizeObserver | null>(null);
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    watcher.current?.disconnect();
    watcher.current = new ResizeObserver(() => setPaneHeight(node.offsetHeight));
    watcher.current.observe(node);
  }, []);

  useEffect(() => {
    if (!open) return;
    setStep("what");
    setDir(1);
    setPaneHeight(null);
    setTitle("");
    setPrice("");
    setLink("");
    setDays(null);
    setError(null);
    setCanPaste(typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function");
    // A note that closes takes its last answer with it.
    return () => clearTimeout(finishing.current);
  }, [open]);

  // Each question starts with the cursor on its line.
  useEffect(() => {
    if (open) field.current?.focus({ preventScroll: true });
  }, [open, step]);

  const cents = parsePrice(price);
  const over = cents !== null && maxPriceCents > 0 && cents > maxPriceCents;

  function go(next: Step) {
    buzz(6);
    setError(null);
    setDays(null);
    setDir(BEFORE[step] === next ? -1 : 1);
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
      if (!parseLink(link)) return setError(BAD_LINK);
      return go("when");
    }
  }

  /** The last answer: the tick draws itself, then the wish goes to the letter. */
  function pick(picked: number) {
    if (days !== null) return;
    setDays(picked);
    finishing.current = setTimeout(() => onDone(title, price, link, picked), 480);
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

  const before = BEFORE[step];
  const hint = error
    ? error
    : step === "price" && over
      ? `El máximo por regalo es ${euros(maxPriceCents)}. Puedes añadirlo igual.`
      : " ";

  return (
    <Note
      open={open}
      title={QUESTIONS[step]}
      showTitle={false}
      onClose={onClose}
      onBack={before ? () => go(before) : undefined}
    >
      <form onSubmit={submit} noValidate>
        <motion.div
          className="panes"
          animate={{ height: paneHeight ?? "auto" }}
          transition={{ type: "spring", stiffness: 380, damping: 36 }}
        >
          <AnimatePresence initial={false} custom={dir} mode="popLayout">
            <motion.div
              key={step}
              custom={dir}
              variants={{
                from: (d: number) => ({ x: `${d * 108}%` }),
                here: { x: 0 },
                gone: (d: number) => ({ x: `${d * -108}%` }),
              }}
              initial="from"
              animate="here"
              exit="gone"
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
            >
              <div ref={measure}>
                <h2>{QUESTIONS[step]}</h2>
                {step !== "what" && (
                  <p className="pencil">
                    {title.trim()}
                    {step !== "price" && cents ? `, ${euros(cents)}` : ""}
                  </p>
                )}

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
                    {canPaste && link === "" && (
                      <button type="button" className="penlink" onClick={paste}>
                        Pegar
                      </button>
                    )}
                  </div>
                )}

                {step === "when" && <Choices reyes={reyes} today={today} days={days} onPick={pick} />}

                {/* The last question answers itself with one tap. The others need "Siguiente". */}
                {step !== "when" && (
                  <>
                    <p className="pencil" role="status" data-tone={error ? "brick" : undefined}>
                      {hint}
                    </p>
                    <div className="note-actions">
                      {step === "where" ? (
                        <button type="button" className="penlink" onClick={() => onDone(title, price)}>
                          Lo pongo luego
                        </button>
                      ) : (
                        <span />
                      )}
                      <SealSmall type="submit" icon={<ArrowRight size={24} />}>
                        Siguiente
                      </SealSmall>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>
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
    if (!parseLink(link)) return setError(BAD_LINK);
    if (days === null) return setError("Marca cuánto tarda en llegar.");
    onSave(shown, link, days);
  }

  const linkOk = parseLink(link) !== null;
  const status: { text: string; tone?: "brick" | "pine" } = error
    ? { text: error, tone: "brick" }
    : days === null
      ? { text: " " }
      : isLate(reyes, days, today)
        ? { text: "No llega antes de Reyes. Prueba con otra tienda.", tone: "brick" }
        : { text: `Llega a tiempo si se compra hasta el ${longDay(buyBy(reyes, days))}.`, tone: "pine" };

  return (
    <Note open={wish !== null} title={shown ? `${shown.title}, ${euros(shown.priceCents)}` : ""} onClose={onClose}>
      {shown && locked && <p className="pencil">{shown.shop || "Sin tienda"}</p>}
      {shown && !locked && (
        <form onSubmit={save} noValidate>
          <label className="note-question" htmlFor="wish-link">
            {QUESTIONS.where}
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
            {canPaste && link === "" && (
              <button type="button" className="penlink" onClick={paste}>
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
                <legend className="note-question" style={{ paddingTop: 8 }}>
                  {QUESTIONS.when}
                </legend>
                <Choices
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

          <p className="pencil" role="status" data-tone={status.tone}>
            {status.text}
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
