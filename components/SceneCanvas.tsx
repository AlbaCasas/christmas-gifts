"use client";

/**
 * Everything that moves in the air: twinkling stars, snow, a shooting star
 * now and then, and the gold dust that other components ask for.
 *
 * Two canvases share one animation loop. The back one is behind the letter.
 * The front one is over it, for the dust and a few close snowflakes, which
 * gives the scene depth.
 */
import { useEffect, useRef } from "react";
import { onBurst } from "@/lib/fx";

type Star = { x: number; y: number; r: number; phase: number; speed: number };
type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number; gold: boolean; near: boolean };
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
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      for (const canvas of [back!, front!]) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      bc!.setTransform(dpr, 0, 0, dpr, 0, 0);
      fc!.setTransform(dpr, 0, 0, dpr, 0, 0);

      const area = width * height;
      stars = Array.from({ length: Math.min(140, Math.round(area / 6500)) }, () => ({
        x: Math.random() * width,
        y: Math.random() * height * 0.82,
        r: rand(0.4, 1.5),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.3, 1.4),
      }));
      const far = Math.min(80, Math.round(area / 11000));
      flakes = Array.from({ length: far + 7 }, (_, i) => makeFlake(i >= far, true));
      if (still) drawStill();
    }

    function makeFlake(near: boolean, anywhere: boolean): Flake {
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -10,
        r: near ? rand(2.6, 4.6) : rand(0.7, 2.2),
        vy: near ? rand(34, 52) : rand(9, 26),
        sway: near ? rand(14, 26) : rand(5, 16),
        phase: rand(0, Math.PI * 2),
        gold: Math.random() < 0.16,
        near,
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
        const alpha = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
        bc!.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        bc!.beginPath();
        bc!.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        bc!.fill();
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

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy * dt;
        f.x += Math.sin(t * 0.6 + f.phase) * f.sway * dt + 4 * dt;
        if (f.y > height + 12 || f.x > width + 12) flakes[i] = makeFlake(f.near, false);
        const ctx = f.near ? fc! : bc!;
        const tone = f.gold ? GOLD : "255, 255, 255";
        if (f.near) {
          const soft = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2.2);
          soft.addColorStop(0, `rgba(${tone}, 0.42)`);
          soft.addColorStop(1, `rgba(${tone}, 0)`);
          ctx.fillStyle = soft;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(${tone}, ${0.4 + 0.4 * (f.r / 2.2)})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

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
