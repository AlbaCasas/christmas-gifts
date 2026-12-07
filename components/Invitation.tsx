"use client";

/**
 * The way the letter comes to a person for the first time.
 *
 * The star sends it. The folded letter leaves the star, falls like a leaf with
 * a trail of gold dust, and lands in its place. Then it floats and waits.
 * When the person unfolds it, it stops in its place. It does not travel.
 */
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { burst } from "@/lib/fx";

export function FromStar({
  active,
  floating,
  onDepart,
  onLand,
  children,
}: {
  /** True when the sheet must fall from the star. Read once, when the page opens. */
  active: boolean;
  /** True while the folded sheet waits for a tap. */
  floating: boolean;
  /** The sheet leaves the star now. */
  onDepart: () => void;
  /** The sheet is in its place. */
  onLand: () => void;
  children: ReactNode;
}) {
  const still = useReducedMotion();
  const holder = useRef<HTMLDivElement>(null);
  const falls = useRef(active);

  // 0 at the star, 1 in its place.
  const flight = useMotionValue(falls.current ? 0 : 1);
  // 0 at rest, 1 at the top of the slow float.
  const lift = useMotionValue(0);
  // From the place of the sheet to the star, and the middle of the sheet on screen.
  const from = useRef({ x: 0, y: 0 });
  const home = useRef({ x: 0, y: 0 });

  // The sheet falls first, on the side of the star, and then glides to its
  // place. A small swing makes it a leaf.
  const x = useTransform(() => {
    const p = flight.get();
    return from.current.x * (1 - p * p) + Math.sin(p * Math.PI * 2) * 22 * (1 - p);
  });
  const y = useTransform(() => from.current.y * (1 - flight.get()) ** 2 - 6 * lift.get());
  const scale = useTransform(() => (flight.get() === 0 ? 0 : 0.14 + 0.86 * flight.get()));
  const rotate = useTransform(() => {
    const p = flight.get();
    return 20 * Math.cos(p * Math.PI * 2) * (1 - p) - 0.8 * lift.get();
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
    if (!falls.current) return;
    const star = document.querySelector(".scene-star svg")?.getBoundingClientRect();
    const box = holder.current?.getBoundingClientRect();
    if (still || !star || !box) {
      flight.set(1);
      onLand();
      return;
    }
    home.current = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    from.current = {
      x: star.left + star.width / 2 - home.current.x,
      y: star.top + star.height * 0.42 - home.current.y,
    };
    const depart = setTimeout(onDepart, 450);
    const controls = animate(flight, 1, { duration: 1.7, delay: 0.6, ease: [0.3, 0.55, 0.3, 1] });
    controls.then(onLand);
    return () => {
      clearTimeout(depart);
      controls.stop();
    };
    // The sheet falls once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The sheet is light: it floats while it waits. It comes to rest when it is unfolded.
  useEffect(() => {
    if (!floating || still) {
      const rest = animate(lift, 0, { duration: 0.25, ease: "easeOut" });
      return () => rest.stop();
    }
    const float = animate(lift, [0, 1, 0], { duration: 5.5, ease: "easeInOut", repeat: Infinity });
    return () => float.stop();
  }, [floating, still, lift]);

  return (
    <motion.div ref={holder} style={{ x, y, scale, rotate }}>
      {children}
    </motion.div>
  );
}
