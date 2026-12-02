import type { SoundSet } from "./audio-types.ts";
import { magicBalloonIsRelease } from "./magic-balloon.ts";

const nose = new URL("./assets/magic-balloon/nose inhale master(1).mp3", import.meta.url).href;
const inflation = new URL("./assets/magic-balloon/baloon long master(1).mp3", import.meta.url).href;
const release = new URL("./assets/magic-balloon/baloon empty master(1).mp3", import.meta.url).href;

// Provisional recordings and the gains used for the approved Option A review.
const noseCue = { url: nose, gain: 10 ** (18 / 20) };
const inflationCue = { url: inflation, gain: 10 ** (8 / 20) };
const releaseCue = { url: release, gain: 1 };

export function magicBalloonSoundSet(fallback: SoundSet): SoundSet {
  return {
    ...fallback,
    id: "magic-balloon",
    recordings: { inhale: nose, exhale: inflation, holdAfterInhale: null, holdAfterExhale: null },
    phaseCues: {
      sources: [nose, inflation, release],
      at: (phase) => phase.index === 0
        ? (magicBalloonIsRelease(phase.key) ? releaseCue : noseCue)
        : phase.index === 2 ? inflationCue : undefined,
    },
  };
}
