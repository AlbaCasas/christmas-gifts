"use client";

/**
 * The controls of this world.
 * SealHold: press and hold the wax seal to make something final happen.
 * SealSmall: a red dot with words next to it, to answer a question.
 * Note: a sheet of paper that comes up from the bottom, for a question or a list.
 */
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { burstFrom, buzz, sound } from "@/lib/fx";
import { ArrowLeft, Close, SealCrown } from "./icons";

const HOLD_MS = 1100;
const RING = 2 * Math.PI * 50;

export function SealHold({
  label,
  waiting,
  disabled = false,
  onSealed,
}: {
  /** What a hold does, for example "Mantén pulsado para sellar". */
  label: string;
  /** Shown instead of the label while the seal cannot be used. */
  waiting?: string;
  disabled?: boolean;
  onSealed: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [nudge, setNudge] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const frame = useRef(0);
  const state = useRef({ holding: false, done: false, start: 0, step: 0 });

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function finish() {
    state.current.done = true;
    state.current.holding = false;
    setHolding(false);
    setProgress(1);
    buzz(24);
    sound.tick();
    burstFrom(button.current, 14, 0.7);
    onSealed();
  }

  function begin() {
    if (disabled || state.current.done || state.current.holding) return;
    state.current = { holding: true, done: false, start: performance.now(), step: 0 };
    setHolding(true);
    buzz(8);
    const tick = (now: number) => {
      if (!state.current.holding) return;
      const p = Math.min(1, (now - state.current.start) / HOLD_MS);
      setProgress(p);
      // The phone ticks a little harder as the wax sets.
      const step = Math.floor(p * 5);
      if (step > state.current.step) {
        state.current.step = step;
        buzz(5 + step * 3);
      }
      if (p >= 1) finish();
      else frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }

  function release() {
    if (!state.current.holding || state.current.done) return;
    state.current.holding = false;
    cancelAnimationFrame(frame.current);
    setHolding(false);
    setProgress(0);
    // A short tap does nothing, so the label shakes to say "hold".
    setNudge(true);
    setTimeout(() => setNudge(false), 520);
  }

  function onKey(event: KeyboardEvent, down: boolean) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (down && !event.repeat) begin();
    if (!down) release();
  }

  // Screen readers send a click with no pointer. They must not have to hold.
  function onClick(event: MouseEvent) {
    if (event.detail === 0 && !disabled && !state.current.done && !state.current.holding) finish();
  }

  return (
    <div className="seal-zone">
      <button
        ref={button}
        type="button"
        className="seal-hold"
        data-ready={!disabled && !holding && progress === 0}
        data-holding={holding}
        disabled={disabled}
        aria-label={label}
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
        <svg className="seal-ring" viewBox="0 0 108 108" aria-hidden="true">
          <circle cx="54" cy="54" r="50" strokeDasharray={RING} strokeDashoffset={RING * (1 - progress)} />
        </svg>
        <span className="wax">
          <SealCrown />
        </span>
      </button>
      <p className="seal-label" data-nudge={nudge} aria-live="polite">
        {disabled && waiting ? waiting : label}
      </p>
    </div>
  );
}

export function SealSmall({
  children,
  icon,
  onNight = false,
  disabled = false,
  type = "button",
  onClick,
}: {
  children: ReactNode;
  icon: ReactNode;
  onNight?: boolean;
  disabled?: boolean;
  type?: "button" | "submit";
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      className={onNight ? "seal-small on-night" : "seal-small"}
      disabled={disabled}
      onClick={() => {
        buzz(10);
        onClick?.();
      }}
    >
      <span className="dot">{icon}</span>
      {children}
    </button>
  );
}

/**
 * A sheet of paper that comes up from the bottom edge of the screen.
 *
 * On a phone it has the full width, and its content starts at the top of the
 * sheet. A tall sheet goes almost to the top of the screen: the keyboard comes
 * over its empty bottom part, so the question and the actions do not move.
 * A sheet that is not tall is as high as its content.
 * On a wide screen the sheet is a dialog in the middle.
 *
 * It closes with the cross, with Escape, with a tap outside, or with a pull
 * down on its top edge.
 */
export function Note({
  open,
  title,
  showTitle = true,
  tall = false,
  onClose,
  onBack,
  children,
}: {
  open: boolean;
  title: string;
  /** False when the content writes its own title. */
  showTitle?: boolean;
  /** For a sheet with a line to write on. The keyboard needs the room. */
  tall?: boolean;
  onClose: () => void;
  /** Shows an arrow to go to the question before this one. */
  onBack?: () => void;
  children: ReactNode;
}) {
  const slip = useRef<HTMLDivElement>(null);
  const pull = useDragControls();
  // A dialog in the middle of a wide screen. Read when the sheet opens.
  const wide = open && typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    slip.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  const away = wide ? "70vh" : "100%";

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            className="note-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
          />
          <div key="wrap" className="note-wrap">
            <motion.div
              ref={slip}
              className="note"
              data-tall={tall}
              role="dialog"
              aria-modal="true"
              aria-label={title}
              tabIndex={-1}
              initial={{ y: away }}
              animate={{ y: 0 }}
              exit={{ y: away, transition: { duration: 0.26, ease: [0.4, 0, 1, 1] } }}
              transition={{ type: "spring", stiffness: 330, damping: 36 }}
              drag={wide ? false : "y"}
              dragControls={pull}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 1 }}
              dragTransition={{ bounceStiffness: 520, bounceDamping: 44 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 110 || info.velocity.y > 600) onClose();
              }}
            >
              {/* The top edge: the person can pull the sheet down from here. */}
              <div className="note-top" onPointerDown={(event) => !wide && pull.start(event)}>
                {onBack ? (
                  <button type="button" className="note-icon" onClick={onBack} aria-label="Pregunta anterior">
                    <ArrowLeft />
                  </button>
                ) : (
                  <span />
                )}
                <span className="note-handle" aria-hidden="true" />
                <button type="button" className="note-icon" onClick={onClose} aria-label="Cerrar">
                  <Close />
                </button>
              </div>
              {showTitle && <h2>{title}</h2>}
              {children}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

/** A hand-drawn box with a tick. The parent sets its state with CSS. */
export function TickBox({ className }: { className?: string }) {
  return (
    <svg className={className} width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <path className="box" d="M4.5 5.2c5-.6 11.5-.7 16.800-.1.5 5 .6 11 .1 16.300-5.5.6-11.300.6-16.700 0-.6-5.300-.7-10.900-.2-16.200z" />
      <path className="mark" d="m7 13.500 4.200 4.500L20.500 6.500" />
    </svg>
  );
}
