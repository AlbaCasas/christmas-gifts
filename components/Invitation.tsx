"use client";

/**
 * The first thing a person sees: a blank sheet for the letter.
 *
 * The star sends it. The sheet leaves the star, falls like a leaf with a trail
 * of gold dust, and lands under the greeting. Then it floats and waits. A tap
 * brings the first question up from the bottom of the screen.
 */
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { burst } from "@/lib/fx";
import { Quill } from "./icons";

export function Invitation({
  onStart,
  onDepart,
}: {
  onStart: () => void;
  /** The sheet leaves the star now. */
  onDepart: () => void;
}) {
  const still = useReducedMotion();
  const holder = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(false);

  // 0 at the star, 1 in its place.
  const flight = useMotionValue(0);
  // From the place of the sheet to the star, and the middle of the sheet on screen.
  const from = useRef({ x: 0, y: 0 });
  const home = useRef({ x: 0, y: 0 });

  // The sheet falls first, on the side of the star, and then glides to its
  // place. So it does not cross the greeting. A small swing makes it a leaf.
  const x = useTransform(() => {
    const p = flight.get();
    return from.current.x * (1 - p * p) + Math.sin(p * Math.PI * 2) * 22 * (1 - p);
  });
  const y = useTransform(() => from.current.y * (1 - flight.get()) ** 2);
  const scale = useTransform(() => (flight.get() === 0 ? 0 : 0.14 + 0.86 * flight.get()));
  const rotate = useTransform(() => {
    const p = flight.get();
    return 20 * Math.cos(p * Math.PI * 2) * (1 - p);
  });

  // The gold dust starts behind the sheet, and it stops before the sheet is
  // in its place. So it never covers the words.
  const lastSpot = useRef<{ x: number; y: number } | null>(null);
  useMotionValueEvent(flight, "change", (p) => {
    if (p < 0.03 || p > 0.6) return;
    const spot = { x: home.current.x + x.get(), y: home.current.y + y.get() };
    const before = lastSpot.current;
    lastSpot.current = spot;
    if (!before) return;
    const dx = spot.x - before.x;
    const dy = spot.y - before.y;
    const moved = Math.hypot(dx, dy);
    if (moved < 0.5) return;
    const back = 70 * scale.get();
    burst(spot.x - (dx / moved) * back, spot.y - (dy / moved) * back, 1, 0.25);
  });

  useEffect(() => {
    const star = document.querySelector(".scene-star svg")?.getBoundingClientRect();
    const box = holder.current?.getBoundingClientRect();
    if (still || !star || !box) {
      flight.set(1);
      setLanded(true);
      return;
    }
    home.current = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    from.current = {
      x: star.left + star.width / 2 - home.current.x,
      y: star.top + star.height * 0.42 - home.current.y,
    };
    const depart = setTimeout(onDepart, 450);
    const controls = animate(flight, 1, { duration: 1.7, delay: 0.6, ease: [0.3, 0.55, 0.3, 1] });
    controls.then(() => setLanded(true));
    return () => {
      clearTimeout(depart);
      controls.stop();
    };
    // The sheet falls once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <motion.div ref={holder} className="invite" style={{ x, y, scale, rotate }}>
      <button type="button" className="blank-letter" data-hot={landed} onClick={onStart}>
        <b>Escribe tu carta</b>
        <span className="invite-last">
          <b>a los Reyes</b>
          <span className="dot" aria-hidden="true">
            <Quill size={20} />
          </span>
        </span>
      </button>
    </motion.div>
  );
}
