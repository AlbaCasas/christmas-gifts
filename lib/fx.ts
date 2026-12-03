/**
 * Small effects that any component can ask for: gold dust, sound and vibration.
 * Browser only. Every function is safe to call on the server (it does nothing).
 */

// Gold dust. The canvas in components/SceneCanvas.tsx listens and draws it.

export type Burst = { x: number; y: number; count: number; power: number };
type Listener = (burst: Burst) => void;
const listeners = new Set<Listener>();

export function onBurst(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Dust flies out from a point of the screen (client coordinates). */
export function burst(x: number, y: number, count = 18, power = 1): void {
  for (const listener of listeners) listener({ x, y, count, power });
}

/** Dust flies out from the middle of an element. */
export function burstFrom(element: Element | null, count = 18, power = 1): void {
  if (!element) return;
  const box = element.getBoundingClientRect();
  burst(box.left + box.width / 2, box.top + box.height / 2, count, power);
}

// Vibration. Phones that do not support it ignore the call.

export function buzz(pattern: number | number[] = 10): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Some browsers refuse outside a tap. Nothing to do.
  }
}

// Sound. All sounds are made in the browser: there are no audio files.

const SOUND_KEY = "amigo:sonido";
let audio: AudioContext | null = null;
let muted: boolean | null = null;

export function isMuted(): boolean {
  if (muted === null) {
    try {
      muted = window.localStorage.getItem(SOUND_KEY) === "no";
    } catch {
      muted = false;
    }
  }
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    window.localStorage.setItem(SOUND_KEY, value ? "no" : "si");
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
}

function context(): AudioContext | null {
  if (typeof window === "undefined" || isMuted()) return null;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    return audio;
  } catch {
    return null;
  }
}

/** One soft bell note. */
function bell(ctx: AudioContext, frequency: number, at: number, length: number, volume: number): void {
  for (const [ratio, level] of [
    [1, 1],
    [2.76, 0.28],
    [5.4, 0.1],
  ]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency * ratio;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume * level, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length / ratio ** 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + length);
  }
}

function noise(ctx: AudioContext, at: number, length: number, volume: number, from: number, to: number): void {
  const frames = Math.floor(ctx.sampleRate * length);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + length * 0.3);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(at);
}

export const sound = {
  /** A star lights up. */
  star() {
    const ctx = context();
    if (!ctx) return;
    bell(ctx, 1318.5, ctx.currentTime, 0.9, 0.05);
    bell(ctx, 1975.5, ctx.currentTime + 0.07, 0.9, 0.035);
  },
  /** A soft tick: a wish lands on the paper, a stamp is chosen. */
  tick() {
    const ctx = context();
    if (!ctx) return;
    bell(ctx, 880, ctx.currentTime, 0.25, 0.03);
  },
  /** The wax seal presses down. */
  seal() {
    const ctx = context();
    if (!ctx) return;
    const at = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(150, at);
    osc.frequency.exponentialRampToValueAtTime(48, at + 0.22);
    gain.gain.setValueAtTime(0.22, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.32);
    noise(ctx, at, 0.08, 0.05, 900, 300);
  },
  /** The envelope flies to the star. */
  flight() {
    const ctx = context();
    if (!ctx) return;
    noise(ctx, ctx.currentTime, 0.9, 0.035, 400, 2600);
  },
  /** Something good is revealed: the star flares, the errands open. */
  magic() {
    const ctx = context();
    if (!ctx) return;
    [1046.5, 1318.5, 1568, 2093].forEach((note, i) => bell(ctx, note, ctx.currentTime + i * 0.085, 1.3, 0.04));
  },
  /** A rubber stamp: bought. */
  stamp() {
    const ctx = context();
    if (!ctx) return;
    noise(ctx, ctx.currentTime, 0.07, 0.08, 500, 180);
    bell(ctx, 660, ctx.currentTime + 0.02, 0.3, 0.025);
  },
};
