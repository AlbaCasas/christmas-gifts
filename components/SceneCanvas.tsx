"use client";

/**
 * Everything that moves in the air: small stars that twinkle, light snow,
 * a shooting star now and then, and the gold dust that other components ask for.
 *
 * Two canvases share one animation loop. The back one is behind the page.
 * The front one is over it and only shows the gold dust.
 * All of it is small, white and sharp: it must never look like dirt on the screen.
 */
import { useEffect, useRef } from "react";
import { onBurst } from "@/lib/fx";

type Star = { x: number; y: number; r: number; phase: number; speed: number; glint: boolean };
type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number };
type Dust = { x: number; y: number; vx: number; vy: number; life: number; span: number; r: number; spin: number };
type Shooting = { x: number; y: number; vx: number; vy: number; life: number };

const GOLD = "240, 194, 75";

export function SceneCanvas() {
  const backRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const back = backRef.current;
    const front = frontRef.current;
    const bc = back?.getContext("2d");
    const fc = front?.getContext("2d");
    if (!back || !front || !bc || !fc) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    let flakes: Flake[] = [];
    const dust: Dust[] = [];
    let shooting: Shooting | null = null;
    let nextShooting = rand(4, 9);

    function resize() {
      // The canvases have a fixed size in CSS (the largest height of the screen).
      const w = back!.clientWidth || window.innerWidth;
      const h = back!.clientHeight || window.innerHeight;
      // A phone browser hides its bars during a scroll, and that changes the
      // height a little many times. It is not a new screen: keep every star where it is.
      if (w === width && Math.abs(h - height) < 160) return;
      const first = width === 0 || height === 0;
      const scaleX = first ? 1 : w / width;
      const scaleY = first ? 1 : h / height;
      width = w;
      height = h;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const canvas of [back!, front!]) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      bc!.setTransform(dpr, 0, 0, dpr, 0, 0);
      fc!.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (first) {
        const area = width * height;
        stars = Array.from({ length: Math.min(90, Math.round(area / 9000)) }, () => ({
          x: Math.random() * width,
          y: Math.random() * height * 0.66,
          r: rand(0.5, 1.2),
          phase: rand(0, Math.PI * 2),
          speed: rand(0.3, 1.2),
          // One star in eight flashes with four points at its brightest.
          glint: Math.random() < 0.125,
        }));
        flakes = Array.from({ length: Math.min(46, Math.round(area / 16000)) }, () => makeFlake(true));
      } else {
        // A real change, such as a turned phone: the sky stretches, it does not start again.
        for (const item of [...stars, ...flakes]) {
          item.x *= scaleX;
          item.y *= scaleY;
        }
      }
      if (still) drawStill();
    }

    function makeFlake(anywhere: boolean): Flake {
      // Bigger flakes are closer: they fall faster and sway more.
      const r = rand(0.9, 2.1);
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -6,
        r,
        vy: 10 + r * 11,
        sway: 3 + r * 5,
        phase: rand(0, Math.PI * 2),
      };
    }

    function drawStill() {
      bc!.clearRect(0, 0, width, height);
      for (const s of stars) {
        bc!.fillStyle = `rgba(255, 255, 255, ${0.35 + 0.4 * Math.abs(Math.sin(s.phase))})`;
        bc!.beginPath();
        bc!.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        bc!.fill();
      }
    }

    const stopBurst = onBurst(({ x, y, count, power }) => {
      if (still) return;
      for (let i = 0; i < count; i++) {
        const angle = rand(0, Math.PI * 2);
        const speed = rand(40, 190) * power;
        dust.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 50 * power,
          life: 0,
          span: rand(0.6, 1.3),
          r: rand(1.2, 3.2),
          spin: rand(0, Math.PI),
        });
      }
    });

    let frame = 0;
    let last = performance.now();

    function tick(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;

      bc!.clearRect(0, 0, width, height);
      fc!.clearRect(0, 0, width, height);

      for (const s of stars) {
        const bright = 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
        const alpha = 0.25 + 0.6 * bright;
        bc!.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        bc!.beginPath();
        bc!.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        bc!.fill();
        if (s.glint && bright > 0.78) {
          // Two thin lines that grow and go: a small four-point flash.
          const reach = s.r * 5 * ((bright - 0.78) / 0.22);
          bc!.fillRect(s.x - reach, s.y - 0.4, reach * 2, 0.8);
          bc!.fillRect(s.x - 0.4, s.y - reach, 0.8, reach * 2);
        }
      }

      nextShooting -= dt;
      if (!shooting && nextShooting <= 0) {
        const angle = rand(0.28, 0.5);
        const speed = rand(620, 820);
        shooting = {
          x: rand(width * 0.05, width * 0.55),
          y: rand(height * 0.04, height * 0.26),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
        };
        nextShooting = rand(9, 17);
      }
      if (shooting) {
        shooting.life += dt;
        shooting.x += shooting.vx * dt;
        shooting.y += shooting.vy * dt;
        const fade = Math.max(0, 1 - shooting.life / 0.85);
        const tail = 0.16;
        const line = bc!.createLinearGradient(
          shooting.x,
          shooting.y,
          shooting.x - shooting.vx * tail,
          shooting.y - shooting.vy * tail,
        );
        line.addColorStop(0, `rgba(255, 255, 255, ${0.9 * fade})`);
        line.addColorStop(1, "rgba(255, 255, 255, 0)");
        bc!.strokeStyle = line;
        bc!.lineWidth = 1.8;
        bc!.lineCap = "round";
        bc!.beginPath();
        bc!.moveTo(shooting.x, shooting.y);
        bc!.lineTo(shooting.x - shooting.vx * tail, shooting.y - shooting.vy * tail);
        bc!.stroke();
        if (fade <= 0) shooting = null;
      }

      bc!.fillStyle = "#ffffff";
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy * dt;
        f.x += Math.sin(t * 0.6 + f.phase) * f.sway * dt;
        if (f.y > height + 6) flakes[i] = makeFlake(false);
        bc!.globalAlpha = 0.35 + 0.25 * f.r;
        bc!.beginPath();
        bc!.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        bc!.fill();
      }
      bc!.globalAlpha = 1;

      for (let i = dust.length - 1; i >= 0; i--) {
        const d = dust[i];
        d.life += dt;
        if (d.life >= d.span) {
          dust.splice(i, 1);
          continue;
        }
        d.vx *= 1 - 2.2 * dt;
        d.vy = d.vy * (1 - 2.2 * dt) + 150 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        const fade = 1 - d.life / d.span;
        const size = d.r * (0.6 + fade);
        // A small four-point glint: two thin crossed diamonds.
        fc!.save();
        fc!.translate(d.x, d.y);
        fc!.rotate(d.spin + d.life * 3);
        fc!.fillStyle = `rgba(${GOLD}, ${fade})`;
        fc!.beginPath();
        fc!.moveTo(0, -size * 2);
        fc!.lineTo(size * 0.5, 0);
        fc!.lineTo(0, size * 2);
        fc!.lineTo(-size * 0.5, 0);
        fc!.closePath();
        fc!.fill();
        fc!.beginPath();
        fc!.moveTo(-size * 2, 0);
        fc!.lineTo(0, size * 0.5);
        fc!.lineTo(size * 2, 0);
        fc!.lineTo(0, -size * 0.5);
        fc!.closePath();
        fc!.fill();
        fc!.restore();
      }

      frame = requestAnimationFrame(tick);
    }

    resize();
    window.addEventListener("resize", resize);
    if (!still) frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      stopBurst();
    };
  }, []);

  return (
    <>
      <canvas ref={backRef} className="scene-canvas" aria-hidden="true" />
      <canvas ref={frontRef} className="fx-canvas" aria-hidden="true" />
    </>
  );
}
