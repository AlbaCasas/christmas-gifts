"use client";

/**
 * The letter to the Kings.
 *
 * The sheet is quiet: a title, the wishes, and one line to add a wish.
 * A wish that is ready shows a gold star and nothing else. A wish that
 * needs something says so in one short line, and a tap opens it.
 *
 * To add a wish, the person answers one question at a time on a small note.
 * A name and a price are enough. "Where to buy it" has three easy answers:
 * a shop in the street, the internet, or "I do not know".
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

type Option<T> = { value: T; label: string; note?: string; dim?: boolean };

/** A short list with a box to tick. One tap answers the question. */
function Pick<T extends string | number>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: Option<T>[];
  value: T | null;
  onPick: (value: T) => void;
}) {
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {options.map((option) => {
        const on = value === option.value;
        return (
          <button
            key={String(option.value)}
            type="button"
            className="choice"
            role="radio"
            aria-checked={on}
            data-on={on}
            data-late={option.dim}
            onClick={() => {
              buzz(10);
              sound.tick();
              onPick(option.value);
            }}
          >
            <TickBox className="tick" />
            <span>{option.label}</span>
            {option.note && <small>{option.note}</small>}
          </button>
        );
      })}
    </div>
  );
}

/** Where a gift can be bought. "any" means the buyer decides. */
type Where = "shop" | "web" | "any";
const WHERE: Option<Where>[] = [
  { value: "shop", label: "En una tienda" },
  { value: "web", label: "En internet" },
  { value: "any", label: "No lo sé" },
];

const shipping = (reyes: Day, today: Day): Option<number>[] =>
  SHIPPING_OPTIONS.map((option) => {
    const late = isLate(reyes, option.days, today);
    return { value: option.days, label: option.label, note: late ? "no llega" : undefined, dim: late };
  });

const STEPS = ["what", "price", "where", "shop", "link", "when"] as const;
type Step = (typeof STEPS)[number];
const QUESTIONS: Record<Step, string> = {
  what: "¿Qué te gustaría?",
  price: "¿Cuánto cuesta?",
  where: "¿Dónde se puede comprar?",
  shop: "¿En qué tienda?",
  link: "Pega aquí el enlace",
  when: "¿Cuánto tarda en llegar?",
};
const BEFORE: Record<Step, Step | null> = {
  what: null,
  price: "what",
  where: "price",
  shop: "where",
  link: "where",
  when: "link",
};
const BAD_LINK = "Ese enlace no parece de una tienda. Cópialo de la página del producto.";
const NO_SHOP = "Escribe el nombre de la tienda.";

/**
 * A new wish. What and how much are the only questions that everybody answers.
 * Then one tap says where to buy it, and only "internet" asks for more.
 */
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
  onDone: (title: string, price: string, link?: string, days?: number, place?: string) => void;
}) {
  const [step, setStep] = useState<Step>("what");
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [where, setWhere] = useState<Where | null>(null);
  const [place, setPlace] = useState("");
  const [link, setLink] = useState("");
  const [days, setDays] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canPaste, setCanPaste] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  // A tick shows for a moment before the note moves on.
  const moving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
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
    setWhere(null);
    setPlace("");
    setLink("");
    setDays(null);
    setError(null);
    setCanPaste(typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function");
    // A note that closes takes its last answer with it.
    return () => clearTimeout(moving.current);
  }, [open]);

  // Each question starts with the cursor on its line.
  useEffect(() => {
    if (open) field.current?.focus({ preventScroll: true });
  }, [open, step]);

  const cents = parsePrice(price);
  const over = cents !== null && maxPriceCents > 0 && cents > maxPriceCents;

  function go(next: Step) {
    clearTimeout(moving.current);
    moving.current = undefined;
    buzz(6);
    setError(null);
    setDays(null);
    setDir(STEPS.indexOf(next) > STEPS.indexOf(step) ? 1 : -1);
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
    if (step === "shop") {
      if (place.trim().length < 2) return setError(NO_SHOP);
      return onDone(title, price, undefined, undefined, place);
    }
    if (step === "link") {
      if (!parseLink(link)) return setError(BAD_LINK);
      return go("when");
    }
  }

  /** One tap. "No lo sé" is a good answer: the wish goes to the letter as it is. */
  function pickWhere(picked: Where) {
    if (moving.current) return;
    setWhere(picked);
    moving.current = setTimeout(() => {
      moving.current = undefined;
      if (picked === "any") onDone(title, price);
      else go(picked === "shop" ? "shop" : "link");
    }, 380);
  }

  /** The last answer: the tick draws itself, then the wish goes to the letter. */
  function pickDays(picked: number) {
    if (moving.current) return;
    setDays(picked);
    moving.current = setTimeout(() => onDone(title, price, link, picked), 480);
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
  const typed = step === "what" || step === "price" || step === "shop" || step === "link";
  const hint = error
    ? error
    : step === "price"
      ? over
        ? `El máximo por regalo es ${euros(maxPriceCents)}. Puedes añadirlo igual.`
        : "Más o menos. No hace falta que sea exacto."
      : step === "link"
        ? "Abre la página del regalo, copia su dirección y pégala aquí."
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

                {step === "where" && <Pick label={QUESTIONS.where} options={WHERE} value={where} onPick={pickWhere} />}

                {step === "shop" && (
                  <input
                    ref={field}
                    id="wish-shop"
                    className="hand-input"
                    value={place}
                    onChange={(e) => {
                      setPlace(e.target.value);
                      setError(null);
                    }}
                    placeholder="Zara, El Corte Inglés…"
                    aria-label={QUESTIONS.shop}
                    maxLength={60}
                    enterKeyHint="done"
                    autoComplete="off"
                  />
                )}

                {step === "link" && (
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
                      placeholder="https://…"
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

                {step === "when" && (
                  <Pick label={QUESTIONS.when} options={shipping(reyes, today)} value={days} onPick={pickDays} />
                )}

                {/* A question with a list answers itself with one tap. The others need the red dot. */}
                {typed && (
                  <>
                    <p className="pencil" role="status" data-tone={error ? "brick" : undefined}>
                      {hint}
                    </p>
                    <div className="note-actions">
                      <span />
                      {step === "shop" ? (
                        <SealSmall type="submit" icon={<Check size={24} />}>
                          Añadir a la carta
                        </SealSmall>
                      ) : (
                        <SealSmall type="submit" icon={<ArrowRight size={24} />}>
                          Siguiente
                        </SealSmall>
                      )}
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
  onSave: (wish: WishView, link: string | null, days: number | null, place: string | null) => void;
  onRemove: (wish: WishView) => void;
}) {
  const [where, setWhere] = useState<Where>("any");
  const [place, setPlace] = useState("");
  const [link, setLink] = useState("");
  const [days, setDays] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canPaste, setCanPaste] = useState(false);
  // Keeps the last wish on screen while the note leaves.
  const [shown, setShown] = useState<WishView | null>(wish);

  useEffect(() => {
    if (!wish) return;
    setShown(wish);
    setWhere(wish.url ? "web" : wish.place ? "shop" : "any");
    setPlace(wish.place ?? "");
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
    if (where === "any") return onSave(shown, null, null, null);
    if (where === "shop") {
      if (place.trim().length < 2) return setError(NO_SHOP);
      return onSave(shown, null, null, place);
    }
    if (!parseLink(link)) return setError(BAD_LINK);
    if (days === null) return setError("Marca cuánto tarda en llegar.");
    onSave(shown, link, days, null);
  }

  const linkOk = parseLink(link) !== null;
  const status: { text: string; tone?: "brick" | "pine" } = error
    ? { text: error, tone: "brick" }
    : where !== "web" || days === null
      ? { text: " " }
      : isLate(reyes, days, today)
        ? { text: "No llega antes de Reyes. Prueba con otra tienda.", tone: "brick" }
        : { text: `Llega a tiempo si se compra hasta el ${longDay(buyBy(reyes, days))}.`, tone: "pine" };

  return (
    <Note open={wish !== null} title={shown ? `${shown.title}, ${euros(shown.priceCents)}` : ""} onClose={onClose}>
      {shown && locked && (
        <p className="pencil">{shown.url ? shown.shop : shown.place ? `En ${shown.place}` : "Donde quieran los Reyes"}</p>
      )}
      {shown && !locked && (
        <form onSubmit={save} noValidate>
          <span className="note-question">{QUESTIONS.where}</span>
          <Pick
            label={QUESTIONS.where}
            options={WHERE}
            value={where}
            onPick={(picked) => {
              setWhere(picked);
              setError(null);
            }}
          />

          {where === "shop" && (
            <>
              <label className="note-question" htmlFor="wish-shop" style={{ paddingTop: 8 }}>
                {QUESTIONS.shop}
              </label>
              <input
                id="wish-shop"
                className="hand-input"
                value={place}
                onChange={(e) => {
                  setPlace(e.target.value);
                  setError(null);
                }}
                placeholder="Zara, El Corte Inglés…"
                maxLength={60}
                autoComplete="off"
              />
            </>
          )}

          {where === "web" && (
            <>
              <label className="note-question" htmlFor="wish-link" style={{ paddingTop: 8 }}>
                {QUESTIONS.link}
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
                  placeholder="https://…"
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
              {(linkOk || days !== null) && (
                <>
                  <span className="note-question" style={{ paddingTop: 8 }}>
                    {QUESTIONS.when}
                  </span>
                  <Pick
                    label={QUESTIONS.when}
                    options={shipping(reyes, today)}
                    value={days}
                    onPick={(picked) => {
                      setDays(picked);
                      setError(null);
                    }}
                  />
                </>
              )}
            </>
          )}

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
