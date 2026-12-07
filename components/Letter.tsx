"use client";

/**
 * The letter to the Kings.
 *
 * The sheet is quiet: a title, the wishes, and one line to add a wish.
 * A wish that is ready shows a gold star and nothing else. A wish that
 * needs something says so in one short line, and a tap opens it.
 * A swipe to the left on a wish shows a red area with a bin: a tap on it, or a
 * long swipe, deletes the wish. For a few seconds a line in its place offers to put it back.
 *
 * To add a wish, the person answers one question at a time on a small note.
 * A name and a price are enough. "Where to buy it" has three easy answers:
 * a shop in the street, the internet, or "I do not know".
 */
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, type PanInfo } from "motion/react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { MIN_GIFTS, SHIPPING_OPTIONS, WISHLIST_GOAL } from "@/lib/config";
import { buzz, sound } from "@/lib/fx";
import { euros } from "@/lib/format";
import { isLate, parseLink, parsePrice, type Day } from "@/lib/rules";
import type { WishView } from "@/lib/view";
import { Note, SealSmall, TickBox } from "./Controls";
import { ArrowRight, Check, Plus, Quill, Trash, WishStar } from "./icons";
import { FromStar } from "./Invitation";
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

/** The width of the red area when it rests open. */
const REVEAL = 72;
const snap = { type: "spring" as const, stiffness: 420, damping: 38 };

/**
 * One wish. A swipe to the left pulls a red area with a bin out of the edge
 * of the paper, under the finger. The words do not move, so the name of the
 * wish stays readable. The page still scrolls up and down.
 */
function WishRow({
  wish,
  note,
  settled,
  open,
  hint,
  onOpen,
  onSwipe,
  onRemove,
}: {
  wish: WishView;
  note: string | null;
  settled: boolean;
  /** True when this row shows its bin. Only one row does at a time. */
  open: boolean;
  /** True once, for the first wish: the bin shows for a moment, so the person knows it is there. */
  hint: boolean;
  onOpen: () => void;
  onSwipe: (open: boolean) => void;
  onRemove: () => void;
}) {
  const still = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  // How much of the red area shows, in pixels.
  const reveal = useMotionValue(0);
  const pan = useRef<{ from: number; sideways: boolean | null }>({ from: 0, sideways: null });
  const moved = useRef(false);

  useEffect(() => {
    const controls = animate(reveal, open ? REVEAL : 0, snap);
    return () => controls.stop();
  }, [open, reveal]);

  useEffect(() => {
    if (!hint || still) return;
    const controls = animate(reveal, [0, 44, 0], { duration: 1.1, delay: 2, ease: "easeInOut" });
    return () => controls.stop();
  }, [hint, still, reveal]);

  function onPan(_: unknown, info: PanInfo) {
    const state = pan.current;
    // The first clear movement decides: sideways is a swipe, up or down is a scroll.
    if (state.sideways === null) {
      if (Math.abs(info.offset.x) < 6 && Math.abs(info.offset.y) < 6) return;
      state.sideways = Math.abs(info.offset.x) > Math.abs(info.offset.y);
      moved.current = state.sideways;
    }
    if (!state.sideways) return;
    const width = box.current?.offsetWidth ?? 300;
    reveal.set(Math.min(width, Math.max(0, state.from - info.offset.x)));
  }

  function onPanEnd(_: unknown, info: PanInfo) {
    setTimeout(() => (moved.current = false), 60);
    if (!pan.current.sideways) return;
    const width = box.current?.offsetWidth ?? 300;
    // A long or fast swipe deletes at once. A short one only shows the bin.
    if (reveal.get() > width * 0.55 || info.velocity.x < -900) {
      buzz(16);
      return onRemove();
    }
    const show = reveal.get() > REVEAL / 2;
    animate(reveal, show ? REVEAL : 0, snap);
    onSwipe(show);
  }

  return (
    <motion.li
      className="line"
      data-wish={wish.id}
      layout="position"
      initial={settled ? { height: 0 } : false}
      animate={{ height: "auto" }}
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
      <motion.div
        ref={box}
        className="line-swipe"
        onPanStart={() => (pan.current = { from: reveal.get(), sideways: null })}
        onPan={onPan}
        onPanEnd={onPanEnd}
      >
        <button
          type="button"
          className="line-main"
          onClick={() => {
            if (moved.current) return;
            if (open) return onSwipe(false);
            onOpen();
          }}
        >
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
        <motion.button
          type="button"
          className="line-delete"
          style={{ width: reveal }}
          aria-label={`Borrar ${wish.title}`}
          tabIndex={open ? 0 : -1}
          onClick={onRemove}
        >
          <Trash size={22} />
        </motion.button>
      </motion.div>
    </motion.li>
  );
}

/** The line that stays for a few seconds where a wish was deleted. */
function GoneRow({ onUndo }: { onUndo: () => void }) {
  return (
    <motion.li
      className="line line-gone"
      initial={{ height: 0 }}
      animate={{ height: 38 }}
      exit={{ height: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      style={{ overflowY: "clip" }}
    >
      <span className="pencil" role="status">
        Regalo borrado
      </span>
      <button type="button" className="penlink" onClick={onUndo}>
        Deshacer
      </button>
    </motion.li>
  );
}

/** The height of the folded letter: the top edge, two lines of handwriting, one empty line. */
const FOLDED = 142;

export function Letter({
  name,
  wishes,
  ready,
  maxPriceCents,
  onNew,
  onOpen,
  onRemove,
  gone,
  onUndo,
  onSeal,
  onFlown,
  folded = false,
  onUnfold,
  onDepart,
}: {
  name: string;
  wishes: WishView[];
  ready: number;
  maxPriceCents: number;
  /** The person wants to add a wish. */
  onNew: () => void;
  onOpen: (wish: WishView) => void;
  onRemove: (wish: WishView) => void;
  /** Where a wish was just deleted. A line there offers to put it back. */
  gone: { index: number } | null;
  onUndo: () => void;
  /** The seal is set on the envelope: save the letter as sent. */
  onSeal: () => void;
  /** The envelope reached the star: show the next scene. */
  onFlown: () => void;
  /** The first visit: the letter is a folded sheet that the star sends. */
  folded?: boolean;
  /** The person taps the folded sheet. */
  onUnfold?: () => void;
  /** The folded sheet leaves the star now. */
  onDepart?: () => void;
}) {
  const settled = useSettled();
  // The folded sheet is in its place and waits for a tap.
  const [landed, setLanded] = useState(false);
  // The words of the folded sheet go away, then the sheet opens.
  const [leaving, setLeaving] = useState(false);
  // True from the tap until the sheet is open. The paper cuts what is below its edge.
  const [unfolding, setUnfolding] = useState(false);
  // True for a letter that was unfolded in this visit: its first words come up.
  const [fresh, setFresh] = useState(false);
  const unfoldTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(unfoldTimer.current), []);

  function unfold() {
    if (leaving) return;
    setLeaving(true);
    setUnfolding(true);
    setFresh(true);
    unfoldTimer.current = setTimeout(() => onUnfold?.(), 170);
  }

  // The wish that shows its bin. Only one at a time.
  const [swiped, setSwiped] = useState<string | null>(null);
  // Once on each device, the first wish moves a little: it shows that a swipe deletes.
  const [hintSwipe, setHintSwipe] = useState(false);
  const hasWishes = wishes.length > 0;
  useEffect(() => {
    if (!hasWishes) return;
    try {
      if (window.localStorage.getItem("amigo:pista-borrar")) return;
      window.localStorage.setItem("amigo:pista-borrar", "1");
      setHintSwipe(true);
    } catch {
      // Private mode: no hint.
    }
  }, [hasWishes]);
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
        <FromStar active={folded} floating={folded && landed && !leaving} onDepart={() => onDepart?.()} onLand={() => setLanded(true)}>
        <motion.article
          className="paper"
          aria-label={folded ? "Tu carta" : `Tu carta. ${gold} de ${wishes.length} regalos listos.`}
          data-leaving={leaving && folded}
          data-fresh={fresh}
          initial={false}
          animate={{ height: folded ? FOLDED : "auto" }}
          transition={{ type: "spring", stiffness: 190, damping: 27 }}
          style={{ overflow: unfolding ? "hidden" : undefined }}
          onAnimationComplete={() => setUnfolding(false)}
        >
          {folded ? (
            // Two lines of handwriting, in the place where the letter starts.
            <button type="button" className="unfold" data-hot={landed && !leaving} onClick={unfold}>
              <span className="fold-line">
                <b>Escribe tu carta</b>
              </span>
              <span className="fold-last">
                <span className="fold-line">
                  <b>a los Reyes</b>
                </span>
                <span className="dot" aria-hidden="true">
                  <Quill size={20} />
                </span>
              </span>
            </button>
          ) : (
            <>
          <h2 className="paper-title">
            <span>Queridos Reyes Magos:</span>
          </h2>

          <ol>
            <AnimatePresence initial={false}>
              {rows.flatMap(({ wish, key }, index) => [
                gone?.index === index ? <GoneRow key="gone" onUndo={onUndo} /> : null,
                <WishRow
                  key={key}
                  wish={wish}
                  note={noteFor(wish, maxPriceCents)}
                  settled={settled}
                  open={swiped === wish.id}
                  hint={hintSwipe && index === 0}
                  onOpen={() => onOpen(wish)}
                  onSwipe={(open) => setSwiped(open ? wish.id : null)}
                  onRemove={() => {
                    setSwiped(null);
                    onRemove(wish);
                  }}
                />,
              ])}
              {gone && gone.index >= rows.length && <GoneRow key="gone" onUndo={onUndo} />}
            </AnimatePresence>
          </ol>

          {/* The one thing to do on this sheet. */}
          <button type="button" className="add-line" data-hot={wishes.length === 0} onClick={onNew}>
            <span className="dot" aria-hidden="true">
              <Plus size={16} />
            </span>
            <span className="written">{wishes.length === 0 ? "Escribe tu primer regalo" : "Añadir otro regalo"}</span>
            <span className="pencil">Pide {WISHLIST_GOAL} o más. Te traerán 2 o 3.</span>
          </button>

          <p className="signature">
            Con cariño,
            <br />
            <b>{name}</b>
          </p>
            </>
          )}
        </motion.article>
        </FromStar>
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

/** A short list with a box to tick. One tap ticks an answer. The action in the foot sends it. */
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
// Each title fits on one line of the sheet, on a small phone too.
const QUESTIONS: Record<Step, string> = {
  what: "¿Qué te gustaría?",
  price: "¿Cuánto cuesta?",
  where: "¿Dónde se compra?",
  shop: "¿En qué tienda?",
  link: "Pega aquí el enlace",
  when: "¿Cuánto tarda?",
};
const BEFORE: Record<Step, Step | null> = {
  what: null,
  price: "what",
  where: "price",
  shop: "where",
  link: "where",
  when: "link",
};
const HINTS: Partial<Record<Step, string>> = {
  price: "Un precio aproximado vale.",
  link: "Copia la dirección de la página.",
};
const BAD_LINK = "Ese enlace no vale. Cópialo otra vez.";

/**
 * Puts the cursor on a line of a sheet. The page must not scroll to the line.
 * iOS can scroll the page to a line in a sheet that moves, also with
 * preventScroll. So, only for the focus call, the line is far above the
 * screen and has no ink. Base UI does the same when a finger taps a line.
 */
function takeCursor(input: HTMLInputElement) {
  const { opacity, transform, transition } = input.style;
  input.style.transition = "none";
  input.style.opacity = "0";
  input.style.transform = "translateY(-2000px)";
  try {
    input.focus({ preventScroll: true });
  } finally {
    input.style.opacity = opacity;
    input.style.transform = transform;
    input.style.transition = transition;
  }
}

/**
 * The note for a wish: a new one, or one that is on the letter already.
 *
 * The note is a bottom sheet. Every question has the same frame: a title, the
 * context, and a body (three answers, or a line to write on). So the sheet
 * has the same height for every question. The actions are in the foot of the
 * sheet: "Borrar" on the left for a wish that is on the letter, and the action
 * on the right. Every question works the same way: give an answer, then touch
 * the action. The action has no wax until there is an answer.
 * The sheet goes up with the keyboard and comes down with it.
 *
 * A new wish starts at "what". A wish on the letter starts at "where".
 */
export function WishNote({
  open,
  editing,
  reyes,
  today,
  maxPriceCents,
  onClose,
  onAdd,
  onSave,
  onRemove,
}: {
  open: boolean;
  /** The wish to change. Null for a new wish. */
  editing: WishView | null;
  reyes: Day;
  today: Day;
  maxPriceCents: number;
  onClose: () => void;
  onAdd: (title: string, price: string, link?: string, days?: number, place?: string) => void;
  onSave: (wish: WishView, link: string | null, days: number | null, place: string | null) => void;
  onRemove: (wish: WishView) => void;
}) {
  // The wish of this visit to the note. It stays while the note leaves.
  const [wish, setWish] = useState<WishView | null>(null);
  const [step, setStep] = useState<Step>("what");
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [where, setWhere] = useState<Where | null>(null);
  const [place, setPlace] = useState("");
  const [link, setLink] = useState("");
  const [days, setDays] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canPaste, setCanPaste] = useState(false);
  const field = useRef<HTMLInputElement | null>(null);
  // Each question starts with the cursor on its line. The line takes it when
  // it comes, in the same tap, so a phone opens its keyboard at once.
  const line = useCallback((input: HTMLInputElement | null) => {
    if (!input) return;
    field.current = input;
    takeCursor(input);
  }, []);
  // True after the last answer is sent, so a second tap does not send it again.
  const sent = useRef(false);
  // The questions move like a strip of film: forward to the left, back to the right.
  const [dir, setDir] = useState(1);

  useEffect(() => {
    if (!open) return;
    sent.current = false;
    setWish(editing);
    setStep(editing ? "where" : "what");
    setDir(1);
    setTitle(editing?.title ?? "");
    setPrice(editing ? String(editing.priceCents / 100) : "");
    setWhere(editing ? (editing.url ? "web" : editing.place ? "shop" : "any") : null);
    setPlace(editing?.place ?? "");
    setLink(editing?.url ?? "");
    setDays(editing?.shippingDays ?? null);
    setError(null);
    setCanPaste(typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function");
    // The note reads the wish when it opens, not while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const cents = parsePrice(price);
  const over = cents !== null && maxPriceCents > 0 && cents > maxPriceCents;
  const first: Step = wish ? "where" : "what";

  function go(next: Step) {
    buzz(6);
    setError(null);
    // A question with answers to tap needs no keyboard: close it now.
    if (next === "where" || next === "when") field.current?.blur();
    setDir(STEPS.indexOf(next) > STEPS.indexOf(step) ? 1 : -1);
    setStep(next);
  }

  /** The last answer is in: write the wish on the letter, or change it. */
  function finish(url: string | null, shippingDays: number | null, shop: string | null) {
    if (sent.current) return;
    sent.current = true;
    if (wish) return onSave(wish, url, shippingDays, shop);
    onAdd(title, price, url ?? undefined, shippingDays ?? undefined, shop ?? undefined);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (step === "what") {
      if (title.trim().length < 2) return setError("Escribe qué regalo es.");
      return go("price");
    }
    if (step === "price") {
      if (cents === null || cents <= 0) return setError("Escribe solo el número. Ejemplo: 25");
      return go("where");
    }
    if (step === "shop") {
      if (place.trim().length < 2) return setError("Escribe el nombre de la tienda.");
      return finish(null, null, place);
    }
    if (step === "link") {
      if (!parseLink(link)) return setError(BAD_LINK);
      return go("when");
    }
    // "No lo sé" is a good answer: the wish is ready as it is.
    if (step === "where") {
      if (!where) return;
      if (where === "any") return finish(null, null, null);
      return go(where === "shop" ? "shop" : "link");
    }
    if (step === "when") {
      if (days === null) return;
      return finish(link, days, null);
    }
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

  const before = step === first ? null : BEFORE[step];
  const context =
    step === "what"
      ? "Un regalo cada vez. Luego añades más."
      : `${title.trim()}${step !== "price" && cents ? `, ${euros(cents)}` : ""}`;
  const hint = error ?? (step === "price" && over ? `Pasa del máximo de ${euros(maxPriceCents)}, pero vale.` : HINTS[step]) ?? " ";
  const written = step === "what" || step === "price" || step === "shop" || step === "link";
  // The action is ready when the question has an answer. It is the same for every question.
  const answer = { what: title, price, where: where ?? "", shop: place, link, when: days === null ? "" : "x" }[step];
  const ready = answer.trim() !== "";
  // The last question writes the wish on the letter.
  const last = step === "shop" || step === "when" || (step === "where" && where === "any");

  return (
    <Note
      open={open}
      title={QUESTIONS[step]}
      showTitle={false}
      frame
      onClose={onClose}
      onBack={before ? () => go(before) : undefined}
      focusRef={written ? field : undefined}
      foot={
        <>
          {wish ? (
            <button type="button" className="quiet" onClick={() => onRemove(wish)}>
              <Trash size={18} />
              Borrar
            </button>
          ) : (
            <span />
          )}
          <SealSmall
            type="submit"
            form="wish-form"
            disabled={!ready}
            icon={last ? <Check size={20} /> : <ArrowRight size={20} />}
          >
            {last ? (wish ? "Guardar" : "Añadir") : "Siguiente"}
          </SealSmall>
        </>
      }
    >
      <form id="wish-form" onSubmit={submit} noValidate>
        <div className="panes">
          <AnimatePresence initial={false} custom={dir} mode="popLayout">
            <motion.div
              key={step}
              className="pane"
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
              <h2>{QUESTIONS[step]}</h2>
              <p className="pane-context">{context}</p>

              {step === "where" && <Pick label={QUESTIONS.where} options={WHERE} value={where} onPick={setWhere} />}
              {step === "when" && (
                <Pick label={QUESTIONS.when} options={shipping(reyes, today)} value={days} onPick={setDays} />
              )}

              {written && (
                <div className="pane-write">
                  {step === "what" && (
                    <input
                      ref={line}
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
                        ref={line}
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

                  {step === "shop" && (
                    <input
                      ref={line}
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
                        ref={line}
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

                  <p className="pane-hint" role="status" data-tone={error ? "brick" : undefined}>
                    {hint}
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

      </form>
    </Note>
  );
}
