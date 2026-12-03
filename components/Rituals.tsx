"use client";

/**
 * The two ceremonies of the journey.
 *
 * HoldToSend: the person presses the open envelope and holds. While they
 * hold, the letter slides in, the flap closes and the wax seal presses down.
 * If they let go early, everything goes back. When the seal is set, the
 * envelope flies to the star.
 *
 * Summons: after the draw, a sealed envelope waits. A tap breaks the seal.
 */
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { burst, burstFrom, buzz, sound } from "@/lib/fx";
import { SealCrown } from "./icons";

const FLAP_OPEN = 180;
const HOLD_MS = 1500;

// The hold, from 0 to 1, in three acts.
const LETTER_IN = 0.5;
const FLAP_SHUT = 0.74;
const SEAL_SET = 0.94;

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

/** The middle of the star on screen. */
function starPoint(): { x: number; y: number } {
  const star = document.querySelector(".scene-star svg");
  if (!star) return { x: window.innerWidth - 90, y: 90 };
  const box = star.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height * 0.42 };
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
/** Where `v` is between `from` and `to`, as 0 to 1. */
const span = (v: number, from: number, to: number) => clamp01((v - from) / (to - from));
const easeOut = (t: number) => 1 - (1 - t) ** 3;

export function HoldToSend({
  label,
  waiting,
  disabled,
  hot,
  onSeal,
  onFlown,
}: {
  label: string;
  /** Shown instead of the label while the letter cannot be sent. */
  waiting: string;
  disabled: boolean;
  /** True when this is the next thing to touch. It gets the gold pulse. */
  hot: boolean;
  /** The seal is set. Save now. */
  onSeal: () => void;
  /** The envelope reached the star. */
  onFlown: () => void;
}) {
  const still = useReducedMotion();
  const trigger = useRef<HTMLButtonElement>(null);
  const sealRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const state = useRef({ holding: false, done: false, start: 0, from: 0 });

  const [active, setActive] = useState(false);
  const [flapInFront, setFlapInFront] = useState(false);
  const [nudge, setNudge] = useState(false);
  const shortTaps = useRef(0);

  // `hold` is how far the hold has gone. `flight` is the trip to the star.
  const hold = useMotionValue(0);
  const flight = useMotionValue(0);
  // Where the small envelope is, from the middle of the screen, and where the star is.
  const from = useRef({ x: 0, y: 0 });
  const to = useRef({ x: 0, y: 0 });

  // The big envelope grows out of the small one, then waits in the middle.
  const settle = () => 1 - easeOut(span(hold.get(), 0, 0.16));
  const x = useTransform(() => from.current.x * settle() + to.current.x * flight.get());
  const y = useTransform(() => from.current.y * settle() + to.current.y * flight.get());
  const scale = useTransform(() => (1 - 0.38 * settle()) * (1 - 0.96 * flight.get()));
  const rotate = useTransform(() => 20 * flight.get());
  const letterY = useTransform(() => -190 * (1 - easeOut(span(hold.get(), 0.04, LETTER_IN))));
  const flapTurn = useTransform(() => FLAP_OPEN * (1 - span(hold.get(), LETTER_IN, FLAP_SHUT)));
  const sealScale = useTransform(() => 2.6 - 1.6 * easeOut(span(hold.get(), FLAP_SHUT + 0.04, SEAL_SET)));
  const sealOpacity = useTransform(() => span(hold.get(), FLAP_SHUT + 0.04, FLAP_SHUT + 0.1));

  // Each act has its own small sound and buzz, like steps of a lock.
  const passed = useRef(0);
  useMotionValueEvent(hold, "change", (v) => {
    // The page steps back while the ceremony plays.
    document.documentElement.style.setProperty("--sending", String(span(v, 0, 0.1)));
    setFlapInFront(v > (LETTER_IN + FLAP_SHUT) / 2);
    for (const [mark, act] of [
      [LETTER_IN, () => (buzz(10), sound.tick())],
      [FLAP_SHUT, () => (buzz(14), sound.tick())],
      [SEAL_SET, () => (buzz([26, 40, 36]), sound.seal(), burstFrom(sealRef.current, 22, 0.9))],
    ] as const) {
      if (passed.current < mark && v >= mark) act();
    }
    passed.current = v;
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
    setTimeout(() => sound.flight(), 260);
    animate(flight, 1, { duration: 0.95, delay: 0.3, ease: [0.6, 0, 0.9, 0.4] }).then(() => {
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
    onSeal();
    fly();
  }

  function measure() {
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return;
    from.current = {
      x: box.left + box.width / 2 - window.innerWidth / 2,
      y: box.top + box.height / 2 - window.innerHeight / 2,
    };
  }

  function begin() {
    if (disabled || state.current.done || state.current.holding) return;
    if (shortTaps.current >= 2) return; // the ceremony already plays by itself
    if (still) {
      // No ceremony: seal at once and move on.
      state.current.done = true;
      onSeal();
      setTimeout(onFlown, 350);
      return;
    }
    measure();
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
    if (event.detail !== 0 || disabled || state.current.done || state.current.holding) return;
    if (still) return begin();
    measure();
    setActive(true);
    state.current.holding = false;
    animate(hold, 1, { duration: HOLD_MS / 1000, ease: "linear" }).then(finish);
  }

  return (
    <div className="send">
      <button
        ref={trigger}
        type="button"
        className="send-trigger"
        data-hot={hot && !disabled && !active}
        disabled={disabled}
        aria-label={label}
        style={{ opacity: active ? 0 : undefined }}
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
        <span className="send-envelope" aria-hidden="true">
          <EnvelopeShell flap={<div className="envelope-flap" style={{ transform: `rotateX(${FLAP_OPEN}deg)` }} />} />
        </span>
      </button>
      <p className="seal-label fades" data-nudge={nudge} aria-live="polite">
        {disabled ? waiting : label}
      </p>

      {/* On the page body, so no moving parent can shift it. */}
      {active &&
        createPortal(
        <div className="ritual" role="status">
          <span className="visually-hidden">Enviando tu carta</span>
          <motion.div style={{ x, y, scale, rotate }}>
            <EnvelopeShell
              letter={<motion.div className="envelope-letter" style={{ y: letterY }} />}
              flap={<motion.div className="envelope-flap" data-front={flapInFront} style={{ rotateX: flapTurn }} />}
              seal={
                <motion.div ref={sealRef} className="seal" style={{ scale: sealScale, opacity: sealOpacity, rotate: -8 }}>
                  <SealCrown />
                </motion.div>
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
  onOpen,
}: {
  title: string;
  hint: string;
  label: string;
  onOpen: () => void;
}) {
  const still = useReducedMotion();
  const [opening, setOpening] = useState(false);
  const [flapInFront, setFlapInFront] = useState(true);

  useEffect(() => {
    if (!opening) return;
    const done = setTimeout(onOpen, still ? 0 : 1250);
    const behind = setTimeout(() => setFlapInFront(false), 410);
    return () => {
      clearTimeout(done);
      clearTimeout(behind);
    };
  }, [opening, onOpen, still]);

  function breakSeal(element: HTMLElement) {
    setOpening(true);
    buzz([30, 30, 14]);
    sound.seal();
    burstFrom(element, 30, 1.1);
    setTimeout(() => sound.magic(), 420);
  }

  // The words leave first, so the open flap and the letter have room.
  const words = { opacity: opening ? 0 : 1, y: opening ? -10 : 0 };

  return (
    <div className="summons">
      <motion.h1 className="display" animate={words} transition={{ duration: 0.2 }}>
        {title}
      </motion.h1>
      <motion.div
        style={{ position: "relative" }}
        animate={opening || still ? { y: 0, rotate: 0 } : { y: [0, -7, 0], rotate: [-1.5, 1.5, -1.5] }}
        transition={opening || still ? { duration: 0.2 } : { duration: 4, repeat: Infinity, ease: "easeInOut" }}
      >
        <EnvelopeShell
          letter={
            <motion.div
              className="envelope-letter"
              initial={false}
              animate={{ y: opening ? -84 : 0 }}
              transition={{ delay: 0.5, duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
            />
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
            <>
              {/* The seal is two halves, so it can break in the middle. */}
              {[-1, 1].map((side) => (
                <motion.div
                  key={side}
                  className="seal"
                  style={{
                    rotate: -8,
                    clipPath:
                      side < 0 ? "polygon(0 0, 54% 0, 46% 100%, 0 100%)" : "polygon(54% 0, 100% 0, 100% 100%, 46% 100%)",
                  }}
                  initial={false}
                  animate={
                    opening
                      ? { x: side * 26, y: 54, rotate: -8 + side * 38, opacity: 0 }
                      : { x: 0, y: 0, rotate: -8, opacity: 1 }
                  }
                  transition={{ duration: 0.5, ease: [0.5, 0, 0.9, 0.5] }}
                >
                  <SealCrown />
                </motion.div>
              ))}
              {!opening && <span className="pulse" style={{ left: "50%", top: "56%" }} />}
            </>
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
      <motion.p className="night-note" animate={words} transition={{ duration: 0.2 }}>
        {hint}
      </motion.p>
    </div>
  );
}
