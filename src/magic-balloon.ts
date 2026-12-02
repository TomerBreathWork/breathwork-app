import type { Rhythm } from "./engine.ts";

export const magicBalloonTransitionSeconds = 0.5;
export const magicBalloonReleaseSeconds = 3;
export const magicBalloonAnchor = [636, 564] as const;
const inflationStops = [0.27, 0.49, 0.73, 1];

export const magicBalloonLimits = {
  0: { min: 2, max: 6, initial: 3 },
  2: { min: 3, max: 12, initial: 5 },
};

export function magicBalloonRhythm(value?: unknown): Rhythm {
  const rhythm = Array.isArray(value) ? value : [];
  const duration = (index: 0 | 2) => {
    const { min, max, initial } = magicBalloonLimits[index];
    const seconds = rhythm[index];
    return Number.isFinite(seconds) ? Math.max(min, Math.min(max, Math.round(seconds))) : initial;
  };
  return [duration(0), magicBalloonTransitionSeconds, duration(2), magicBalloonTransitionSeconds];
}

export const magicBalloonTransition = (index: number) => index === 1 || index === 3;

const breathIndex = (key: string) => Number(key.split("-", 1)[0]);

export function magicBalloonIsRelease(key: string) {
  const index = breathIndex(key);
  return index > 0 && index % 3 === 0;
}

function smoothstep(value: number) {
  const progress = Math.max(0, Math.min(1, value));
  return progress * progress * (3 - 2 * progress);
}

export function magicBalloonSize(phase: {
  key: string;
  index: number;
  progress: number;
  duration: number;
}, reducedMotion = false) {
  const stage = breathIndex(phase.key) % 3;
  const start = inflationStops[stage];
  const end = inflationStops[stage + 1];
  if (phase.index === 3) return end;
  if (phase.index === 2)
    return reducedMotion ? start : start + (end - start) * smoothstep(phase.progress);
  if (phase.index === 0 && magicBalloonIsRelease(phase.key) && !reducedMotion) {
    const release = Math.min(magicBalloonReleaseSeconds, phase.duration);
    return 1 + (start - 1) * smoothstep((phase.progress * phase.duration) / release);
  }
  return start;
}
