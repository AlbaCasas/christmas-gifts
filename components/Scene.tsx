"use client";

/**
 * The night of Reyes, drawn in layers that fill the whole screen:
 *
 *   sky  >  stars and snow  >  the star  >  far dunes and the village
 *   >  the page content  >  the caravan and the near dune  >  close snow and gold dust
 *
 * `progress` (0 to 1) walks the three kings toward the village under the star.
 * `flare` makes the star burst with light for a moment.
 * `arrived` lights every window of the village.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { isMuted, setMuted, sound } from "@/lib/fx";
import { Crowns } from "./icons";
import { SceneCanvas } from "./SceneCanvas";

function Camel({ x, delay }: { x: number; delay: number }) {
  const style = { animationDelay: `${delay}s` } as CSSProperties;
  return (
    <g transform={`translate(${x} 0)`}>
      <g className="camel-body" style={style}>
        <path className="leg leg-a" style={style} d="M9.4 21h2l-.4 12H9.8z" />
        <path className="leg leg-b" style={style} d="M13 21h2l-.2 12h-1.4z" />
        <path className="leg leg-b" style={style} d="M22 21h2l-.1 12h-1.5z" />
        <path className="leg leg-a" style={style} d="M25.6 21h2l.3 12h-1.5z" />
        <ellipse cx="18" cy="19" rx="11" ry="5.2" />
        <ellipse cx="17" cy="14.5" rx="5.5" ry="4" />
        <path d="M27 18C30 16 31 11 32.5 7L35.5 8C34.5 12 33.5 18 30 21Z" />
        <path d="M32 6.2C33 4.6 36.5 4.8 38.6 6.4 39.4 7 39 8.2 38 8.3L33.5 8.8Z" />
        <path d="M32.8 5.4 33.4 3.6 34.4 5.2Z" />
        <path d="M7.2 17C5.6 18.5 5.4 21 6 23L6.8 22.8C6.5 21 6.8 19.2 8 18Z" />
        <path d="M13 15.5C13.5 10 15.5 7.5 17.2 7.5 19 7.5 21 10 21.5 15.5Z" />
        <circle cx="17.2" cy="5.3" r="2.3" />
        <path d="M15 3.4V.8L16.3 2 17.2.4 18.1 2 19.4.8V3.4Z" />
      </g>
    </g>
  );
}

export function Scene({
  progress,
  flare = false,
  arrived = false,
  dim = false,
}: {
  progress: number;
  flare?: boolean;
  arrived?: boolean;
  /** True when a sheet of paper is on screen. The star steps back a little. */
  dim?: boolean;
}) {
  const clamped = Math.min(1, Math.max(0, progress));

  // The far layers move less than the page when it scrolls, and lean a little
  // toward the pointer. Both are small: the goal is depth, not a show.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    const onScroll = () => root.style.setProperty("--sy", String(window.scrollY));
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      root.style.setProperty("--px", String((event.clientX / window.innerWidth - 0.5) * 2));
      root.style.setProperty("--py", String((event.clientY / window.innerHeight - 0.5) * 2));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
    };
  }, []);

  return (
    <>
      <div className="scene-sky" aria-hidden="true" />
      <SceneCanvas />

      <div className="scene" data-flare={flare} data-arrived={arrived} data-dim={dim} aria-hidden="true">
        <div className="scene-star">
          <span className="rays rays-a" />
          <span className="rays rays-b" />
          <span className="halo" />
          <svg width="120" height="154" viewBox="0 0 92 118" fill="#f0c24b">
            <path d="M46 4 52 44 88 50 52 56 46 114 40 56 4 50 40 44Z" />
            <path d="M46 30 49.5 46.5 66 50 49.5 53.5 46 70 42.5 53.5 26 50 42.5 46.5Z" transform="rotate(45 46 50)" />
          </svg>
        </div>

        <svg className="dune dune-far" viewBox="0 0 800 160" preserveAspectRatio="none">
          <defs>
            <linearGradient id="dune-far" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2b4391" />
              <stop offset="1" stopColor="#16285c" />
            </linearGradient>
          </defs>
          <path d="M0 78C120 30 250 96 400 60 540 26 660 70 800 44V160H0Z" fill="url(#dune-far)" />
        </svg>

        {/* The village the kings travel to. Its windows are the only warm light on the ground. */}
        <svg className="village" width="168" height="58" viewBox="0 0 168 58">
          <g fill="#101c47">
            <rect x="8" y="30" width="30" height="28" />
            <rect x="34" y="20" width="26" height="38" />
            <path d="M60 58V32a14 14 0 0 1 28 0v26Z" />
            <rect x="86" y="26" width="34" height="32" />
            <rect x="118" y="36" width="26" height="22" />
            <path d="M152 58V22h2.4v36Z" />
            <path d="M153 22c-7-6-14-5-18-1 6-2 12-1 18 1ZM153 22c7-6 13-5 15 0-5-2-10-2-15 0ZM153 22c-2-8-8-12-13-11 5 2 9 6 13 11ZM153 22c2-8 7-11 11-10-4 2-8 6-11 10Z" />
            <path d="M4 58V34h2v24Z" />
            <path d="M5 34c-5-4-10-3-12 0 4-1 8-1 12 0ZM5 34c5-4 9-3 11 1-4-2-7-2-11-1ZM5 34c-1-6-5-9-9-8 4 2 7 4 9 8Z" />
          </g>
          <g className="windows" fill="#f0c24b">
            <rect x="16" y="38" width="5" height="7" rx="1" />
            <rect x="43" y="28" width="5" height="7" rx="1" />
            <rect x="71" y="36" width="6" height="9" rx="3" />
            <rect x="96" y="34" width="5" height="7" rx="1" />
            <rect x="108" y="34" width="5" height="7" rx="1" />
            <rect x="127" y="43" width="5" height="7" rx="1" />
          </g>
        </svg>

        <svg className="dune dune-mid" viewBox="0 0 800 120" preserveAspectRatio="none">
          <defs>
            <linearGradient id="dune-mid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1c3070" />
              <stop offset="1" stopColor="#0f1c49" />
            </linearGradient>
          </defs>
          <path d="M0 44C160 84 300 12 470 46 610 74 700 40 800 58V120H0Z" fill="url(#dune-mid)" />
        </svg>
      </div>

      <div className="scene-front" aria-hidden="true">
        <div className="caravan" style={{ "--progress": clamped } as CSSProperties}>
          <svg width="126" height="34" viewBox="4 0 126 34">
            <Camel x={0} delay={0} />
            <Camel x={43} delay={-0.5} />
            <Camel x={86} delay={-1} />
          </svg>
        </div>
        <svg className="dune dune-near" viewBox="0 0 800 90" preserveAspectRatio="none">
          <defs>
            <linearGradient id="dune-near" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#101d49" />
              <stop offset="1" stopColor="#070d24" />
            </linearGradient>
          </defs>
          <path d="M0 30C180 4 380 48 560 22 660 8 740 18 800 26V90H0Z" fill="url(#dune-near)" />
        </svg>
      </div>
    </>
  );
}

/** The page content. It sits between the far scene and the near dune. */
export function Stage({ children, center = false }: { children: ReactNode; center?: boolean }) {
  return (
    <div className="stage" data-center={center}>
      {children}
    </div>
  );
}

export function TopBar() {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => setQuiet(isMuted()), []);

  function toggle() {
    const next = !quiet;
    setMuted(next);
    setQuiet(next);
    if (!next) sound.star();
  }

  return (
    <div className="topbar">
      <div className="brand">
        <Crowns />
        Amigo invisible
      </div>
      <button type="button" className="sound" onClick={toggle} aria-pressed={!quiet} aria-label="Sonido">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 10v4h3.5L12 18V6L7.5 10Z" />
          {quiet ? (
            <path d="m16 9.5 5 5M21 9.5l-5 5" />
          ) : (
            <>
              <path d="M15.5 9.2a4 4 0 0 1 0 5.6" />
              <path d="M18.2 6.8a7.4 7.4 0 0 1 0 10.4" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}

export function Countdown({ days }: { days: number }) {
  if (days === 0) return <p className="countdown">Hoy es la noche de Reyes</p>;
  return (
    <p className="countdown">
      {days === 1 ? "Falta" : "Faltan"} <b className="num">{days}</b> {days === 1 ? "día" : "días"} para Reyes
    </p>
  );
}
