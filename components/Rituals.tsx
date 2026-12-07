"use client";

/**
 * The two ceremonies of the journey.
 *
 * HoldToSend: the person presses the open envelope and holds. While they
 * hold, their own letter slides in, the flap closes and the wax seal forms
 * inside a gold ring that fills. If they let go early, everything goes back.
 * When the ring closes, the crown is pressed into the wax and the envelope
 * flies to the star with a trail of gold dust.
 *
 * Before the first hold, the envelope shows the gesture by itself: the letter
 * dips into the envelope while a small ring next to the words fills, again and again.
 *
 * Summons: after the draw, a sealed envelope waits. A tap breaks the seal,
 * the flap opens and the sheet inside comes up. Then the page moves on.
 */
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { burst, burstFrom, buzz, sound } from "@/lib/fx";
import { SealCrown } from "./icons";

const FLAP_OPEN = 180;
const HOLD_MS = 1500;

// The hold, from 0 to 1, in acts.
const RISE = 0.14; // the envelope comes up to the middle and the letter lifts
const LETTER_IN = 0.5; // the letter is inside
const FLAP_SHUT = 0.72; // the flap is closed
const WAX_ON = 0.9; // the wax is on the flap
const SEAL_SET = 0.94; // the ring is closed and the crown is pressed in

/** The waiting envelope is this much smaller than the one of the ceremony. */
const SMALL = 0.62;
/** How far the letter sticks out of the open envelope, and how much it lifts before it goes in. */
const PEEK = -62;
const LIFT = 34;
const RING = 2 * Math.PI * 39;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
/** Where `v` is between `from` and `to`, as 0 to 1. */
const span = (v: number, from: number, to: number) => clamp01((v - from) / (to - from));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
/** Goes a little past the end and comes back, like something soft that lands. */
const easeOutBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

/**
 * Layers, back to front: inside, open flap, letter, pocket, closed flap, seal.
 * An open flap is behind the letter. A closed flap is in front of everything.
 */
function EnvelopeShell({ flap, letter, seal }: { flap: ReactNode; letter?: ReactNode; seal?: ReactNode }) {
  return (
    <div className="envelope">
      <div className="envelope-body" />
      {letter}
      <div className="envelope-front" />
      {flap}
      {seal}
    </div>
  );
}

/** What is written on the small sheet: a title and the first lines, in the person's own words. */
function MiniLetter({ title, lines = [] }: { title: string; lines?: string[] }) {
  return (
    <>
      <b>{title}</b>
      {lines.slice(0, 5).map((line, i) => (
        <span key={i}>{line}</span>
      ))}
    </>
  );
}

/** The middle of the star on screen. */
function starPoint(): { x: number; y: number } {
  const star = document.querySelector(".scene-star svg");
  if (!star) return { x: window.innerWidth - 90, y: 110 };
  const box = star.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height * 0.42 };
}

export function HoldToSend({
  title,
  label,
  hot,
  lines,
  onSeal,
  onFlown,
}: {
  /** What the envelope does, in two or three words. */
  title: string;
  /** How to do it. */
  label: string;
  /** True when this is the next thing to touch. The envelope then shows the gesture by itself. */
  hot: boolean;
  /** The wishes, to write on the small letter. */
  lines: string[];
  /** The seal is set. Save now. */
  onSeal: () => void;
  /** The envelope reached the star. */
  onFlown: () => void;
}) {
  const still = useReducedMotion();
  const trigger = useRef<HTMLButtonElement>(null);
  const envelope = useRef<HTMLSpanElement>(null);
  // How small the waiting envelope is, next to the big one.
  const small = useRef(SMALL);
  const sealRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const state = useRef({ holding: false, done: false, start: 0, from: 0 });

  const [active, setActive] = useState(false);
  const [flapInFront, setFlapInFront] = useState(false);
  const [nudge, setNudge] = useState(false);
  // True when the seal is set. The words under the envelope then leave.
  const [sealed, setSealed] = useState(false);
  const shortTaps = useRef(0);

  // `hold` is how far the hold has gone. `flight` is the trip to the star.
  const hold = useMotionValue(0);
  const flight = useMotionValue(0);
  // All three points are measured from the middle of the screen:
  // where the small envelope is, where the big one waits, and where the star is.
  const from = useRef({ x: 0, y: 0 });
  const rest = useRef({ x: 0, y: 0 });
  const to = useRef({ x: 0, y: 0 });

  // The big envelope grows out of the small one, then waits above the finger.
  const settle = () => 1 - easeOut(span(hold.get(), 0, RISE));
  // The flight is a curve: first almost straight up, then across to the star.
  const path = (axis: "x" | "y") => {
    const f = flight.get();
    const a = rest.current[axis];
    const b = to.current[axis];
    const bend = a + (b - a) * (axis === "x" ? 0.06 : 0.92);
    return (1 - f) ** 2 * a + 2 * (1 - f) * f * bend + f ** 2 * b;
  };
  const x = useTransform(() => from.current.x * settle() + path("x") * (1 - settle()));
  const y = useTransform(() => from.current.y * settle() + path("y") * (1 - settle()));
  const scale = useTransform(() => {
    // The envelope gives a little when the crown is pressed in, then gets small as it flies away.
    const press = 1 - 0.05 * Math.sin(Math.PI * span(hold.get(), SEAL_SET, 1));
    return (1 - (1 - small.current) * settle()) * press * (1 - 0.95 * flight.get() ** 1.4);
  });
  const rotate = useTransform(() => {
    // It leans back before it leaves, then points where it goes.
    const f = flight.get();
    return 26 * f * f - 7 * Math.sin(Math.PI * Math.min(1, f * 2.5)) * (1 - f);
  });

  // The letter lifts a little, as if it took a breath, then slides in.
  const letterY = useTransform(() => {
    const h = hold.get();
    if (h < RISE) return PEEK - LIFT * easeOut(span(h, 0, RISE));
    return (PEEK - LIFT) * (1 - easeInOut(span(h, RISE, LETTER_IN)));
  });
  const flapTurn = useTransform(() => FLAP_OPEN * (1 - easeInOut(span(hold.get(), LETTER_IN, FLAP_SHUT))));
  // The ring fills for the whole hold. The wax grows inside it, and the crown comes last.
  const ringOffset = useTransform(() => RING * (1 - span(hold.get(), 0.03, SEAL_SET)));
  const ringOpacity = useTransform(() => span(hold.get(), 0.02, 0.1) * (1 - span(hold.get(), SEAL_SET, 1)));
  const waxScale = useTransform(() => easeOutBack(span(hold.get(), FLAP_SHUT + 0.02, WAX_ON)));
  const waxOpacity = useTransform(() => span(hold.get(), FLAP_SHUT + 0.02, FLAP_SHUT + 0.05));
  const crownScale = useTransform(() => 1.8 - 0.8 * easeOut(span(hold.get(), WAX_ON, SEAL_SET)));
  const crownOpacity = useTransform(() => span(hold.get(), WAX_ON, SEAL_SET));
  // The small ring next to the words fills with the real hold.
  const hintOffset = useTransform(() => 50.3 * (1 - span(hold.get(), 0.03, SEAL_SET)));

  // Each act has its own small sound and buzz, like steps of a lock.
  const passed = useRef(0);
  useMotionValueEvent(hold, "change", (v) => {
    // The page moves up and out while the ceremony plays, and comes back if the person lets go.
    document.documentElement.style.setProperty("--sending", String(easeInOut(span(v, 0, 0.26))));
    setFlapInFront(v > (LETTER_IN + FLAP_SHUT) / 2);
    for (const [mark, act] of [
      [LETTER_IN, () => (buzz(10), sound.tick())],
      [FLAP_SHUT, () => (buzz(14), sound.tick())],
      [SEAL_SET, () => (buzz([26, 40, 36]), sound.seal(), burstFrom(sealRef.current, 26, 0.9))],
    ] as const) {
      if (passed.current < mark && v >= mark) act();
    }
    passed.current = v;
  });

  // The envelope leaves gold dust behind it on the way to the star.
  // The dust starts at its back edge, so it never covers the seal.
  const lastSpot = useRef<{ x: number; y: number } | null>(null);
  useMotionValueEvent(flight, "change", (f) => {
    if (f <= 0.02 || f >= 1) return;
    const spot = { x: window.innerWidth / 2 + x.get(), y: window.innerHeight / 2 + y.get() };
    const before = lastSpot.current;
    lastSpot.current = spot;
    if (!before) return;
    const dx = spot.x - before.x;
    const dy = spot.y - before.y;
    const moved = Math.hypot(dx, dy);
    if (moved < 0.5) return;
    const back = 96 * scale.get();
    burst(spot.x - (dx / moved) * back, spot.y - (dy / moved) * back, 1, 0.28);
  });

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      document.documentElement.style.removeProperty("--sending");
    },
    [],
  );

  function fly() {
    const star = starPoint();
    to.current = { x: star.x - window.innerWidth / 2, y: star.y - window.innerHeight / 2 };
    lastSpot.current = null;
    setTimeout(() => sound.flight(), 220);
    animate(flight, 1, { duration: 1.05, delay: 0.28, ease: [0.5, 0, 0.75, 0.35] }).then(() => {
      burst(star.x, star.y, 46, 1.5);
      sound.magic();
      buzz([10, 50, 10, 50, 20]);
      onFlown();
    });
  }

  function finish() {
    if (state.current.done) return;
    state.current.done = true;
    state.current.holding = false;
    hold.set(1);
    setSealed(true);
    onSeal();
    fly();
  }

  function measure() {
    // The small envelope waits at the bottom edge of the screen. Its real size is measured.
    const box = envelope.current?.getBoundingClientRect();
    if (!box) return;
    const middle = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    small.current = box.width / 236;
    const smallY = box.top + box.height / 2;
    from.current = { x: box.left + box.width / 2 - middle.x, y: smallY - middle.y };
    // The big envelope waits above the finger, so the hand never covers it.
    const restY = Math.max(190, Math.min(window.innerHeight * 0.42, smallY - 250));
    rest.current = { x: 0, y: restY - middle.y };
    to.current = rest.current;
  }

  function begin() {
    if (state.current.done || state.current.holding) return;
    if (shortTaps.current >= 2) return; // the ceremony already plays by itself
    if (still) {
      // No ceremony: seal at once and move on.
      state.current.done = true;
      onSeal();
      setTimeout(onFlown, 350);
      return;
    }
    if (!active) measure();
    hold.stop();
    state.current = { holding: true, done: false, start: performance.now(), from: hold.get() };
    setActive(true);
    buzz(8);
    const tick = (now: number) => {
      if (!state.current.holding) return;
      const v = Math.min(1, state.current.from + (now - state.current.start) / HOLD_MS);
      hold.set(v);
      if (v >= 1) finish();
      else frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }

  function release() {
    if (!state.current.holding || state.current.done) return;
    state.current.holding = false;
    cancelAnimationFrame(frame.current);
    // A person who taps twice wants to send but does not hold. The ceremony then plays by itself.
    shortTaps.current += 1;
    if (shortTaps.current >= 2) {
      animate(hold, 1, { duration: (HOLD_MS / 1000) * (1 - hold.get()), ease: "linear" }).then(finish);
      return;
    }
    // Everything goes back the way it came.
    animate(hold, 0, { type: "spring", stiffness: 170, damping: 24 }).then(() => {
      if (!state.current.holding && !state.current.done) setActive(false);
    });
    setNudge(true);
    setTimeout(() => setNudge(false), 520);
  }

  function onKey(event: KeyboardEvent, down: boolean) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (down && !event.repeat) begin();
    if (!down) release();
  }

  // Screen readers send a click with no pointer. The ceremony then plays by itself.
  function onClick(event: MouseEvent) {
    if (event.detail !== 0 || state.current.done || state.current.holding) return;
    if (still) return begin();
    measure();
    setActive(true);
    state.current.holding = false;
    animate(hold, 1, { duration: HOLD_MS / 1000, ease: "linear" }).then(finish);
  }

  const letter = <MiniLetter title="Queridos Reyes Magos:" lines={lines} />;

  return (
    <div className="send">
      <button
        ref={trigger}
        type="button"
        className="send-trigger"
        data-hot={hot && !active}
        aria-label={`${title}. ${label}`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          begin();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(event) => onKey(event, true)}
        onKeyUp={(event) => onKey(event, false)}
        onClick={onClick}
        onContextMenu={(event) => event.preventDefault()}
      >
        <span className="send-box" aria-hidden="true">
          <span ref={envelope} className="send-envelope" style={{ opacity: active ? 0 : undefined }}>
            <EnvelopeShell
              letter={<div className="envelope-letter">{letter}</div>}
              flap={<div className="envelope-flap" style={{ transform: `rotateX(${FLAP_OPEN}deg)` }} />}
            />
          </span>
        </span>
        {/* The words say what the envelope does. The small ring fills in a loop: it shows that a hold is needed. */}
        <span className="send-words" data-done={sealed} aria-hidden="true">
          <b>{title}</b>
          <span className="seal-label hold-label" data-nudge={nudge} data-hot={hot && !active}>
            <svg className="hold-hint" width="18" height="18" viewBox="0 0 22 22">
              <circle cx="11" cy="11" r="8" />
              <motion.circle cx="11" cy="11" r="8" style={{ strokeDashoffset: hintOffset }} />
            </svg>
            {label}
          </span>
        </span>
      </button>

      {/* On the page body, so no moving parent can shift it. */}
      {active &&
        createPortal(
          <div className="ritual" role="status">
            <span className="visually-hidden">Enviando tu carta</span>
            <motion.div style={{ x, y, scale, rotate }}>
              <EnvelopeShell
                letter={
                  <motion.div className="envelope-letter" style={{ y: letterY }}>
                    {letter}
                  </motion.div>
                }
                flap={<motion.div className="envelope-flap" data-front={flapInFront} style={{ rotateX: flapTurn }} />}
                seal={
                  <>
                    <motion.div className="hold-ring" style={{ opacity: ringOpacity }}>
                      <svg viewBox="0 0 84 84" aria-hidden="true">
                        <circle cx="42" cy="42" r="39" />
                        <motion.circle cx="42" cy="42" r="39" strokeDasharray={RING} style={{ strokeDashoffset: ringOffset }} />
                      </svg>
                    </motion.div>
                    <motion.div ref={sealRef} className="seal" style={{ scale: waxScale, opacity: waxOpacity }}>
                      <motion.span style={{ display: "grid", scale: crownScale, opacity: crownOpacity }}>
                        <SealCrown />
                      </motion.span>
                    </motion.div>
                  </>
                }
              />
            </motion.div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** A sealed envelope under a title. The person breaks the seal to see their errands. */
export function Summons({
  title,
  hint,
  label,
  sheetTitle,
  onOpen,
}: {
  title: string;
  hint: string;
  label: string;
  /** The words at the top of the sheet inside. */
  sheetTitle: string;
  onOpen: () => void;
}) {
  const still = useReducedMotion();
  const [opening, setOpening] = useState(false);
  const [flapInFront, setFlapInFront] = useState(true);

  useEffect(() => {
    if (!opening) return;
    const behind = setTimeout(() => setFlapInFront(false), 410);
    const done = setTimeout(onOpen, still ? 0 : 1250);
    return () => {
      clearTimeout(behind);
      clearTimeout(done);
    };
  }, [opening, onOpen, still]);

  function breakSeal(element: HTMLElement) {
    setOpening(true);
    buzz([30, 30, 14]);
    sound.seal();
    burstFrom(element, 30, 1.1);
    setTimeout(() => sound.magic(), 420);
  }

  return (
    <div className="summons">
      <h1 className="display">{title}</h1>
      <motion.div
        style={{ position: "relative" }}
        animate={opening || still ? { y: 0 } : { y: [0, -8, 0] }}
        transition={opening || still ? { duration: 0.2 } : { duration: 4, repeat: Infinity, ease: "easeInOut" }}
      >
        <EnvelopeShell
          letter={
            <motion.div
              className="envelope-letter"
              initial={false}
              animate={{ y: opening ? -84 : 0 }}
              transition={{ delay: 0.5, type: "spring", stiffness: 220, damping: 24 }}
            >
              <MiniLetter title={sheetTitle} />
            </motion.div>
          }
          flap={
            <motion.div
              className="envelope-flap"
              data-front={flapInFront}
              initial={false}
              animate={{ rotateX: opening ? FLAP_OPEN : 0 }}
              transition={{ delay: 0.22, duration: 0.38, ease: [0.4, 0, 0.2, 1] }}
            />
          }
          seal={
            opening ? (
              // The seal breaks in two halves that fall off the screen.
              <>
                {[-1, 1].map((side) => (
                  <motion.div
                    key={side}
                    className="seal"
                    style={{
                      clipPath:
                        side < 0 ? "polygon(0 0, 54% 0, 46% 100%, 0 100%)" : "polygon(54% 0, 100% 0, 100% 100%, 46% 100%)",
                    }}
                    initial={{ x: 0, y: 0, rotate: 0 }}
                    animate={{ x: side * 46, y: 900, rotate: side * 120 }}
                    transition={{ duration: 0.75, ease: [0.5, 0, 1, 0.6] }}
                  >
                    <SealCrown />
                  </motion.div>
                ))}
              </>
            ) : (
              <>
                <div className="seal">
                  <SealCrown />
                </div>
                <span className="pulse" style={{ left: "50%", top: "56%" }} />
              </>
            )
          }
        />
        {!opening && (
          <button
            type="button"
            className="seal-button"
            onClick={(event) => breakSeal(event.currentTarget)}
            aria-label={label}
          />
        )}
      </motion.div>
      <p className="night-note">{hint}</p>
    </div>
  );
}
