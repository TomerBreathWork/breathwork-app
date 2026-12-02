import type { KidsSettings } from "./kids-settings.ts";
import { magicBalloonRhythm } from "./magic-balloon.ts";
import type { Settings } from "./settings";

export const magicBalloonSettingsKey = "breath-flow-magic-balloon-settings";

export function normalizeMagicBalloonSettings(value: unknown): KidsSettings {
  const profile = value && typeof value === "object" ? value as Partial<KidsSettings> : {};
  return {
    rhythm: magicBalloonRhythm(profile.rhythm),
    minutes: typeof profile.minutes === "number" && Number.isFinite(profile.minutes)
      ? Math.max(1, Math.min(120, Math.round(profile.minutes))) : 1,
  };
}

export function loadMagicBalloonSettings(): KidsSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(magicBalloonSettingsKey) || "null");
    return normalizeMagicBalloonSettings(saved?.magicBalloon);
  } catch {
    return normalizeMagicBalloonSettings(undefined);
  }
}

export function saveMagicBalloonSettings(profile: KidsSettings) {
  try {
    localStorage.setItem(magicBalloonSettingsKey, JSON.stringify({
      version: 1, magicBalloon: normalizeMagicBalloonSettings(profile),
    }));
  } catch { /* Restricted storage never blocks practice. */ }
}

export function magicBalloonSessionSettings(adult: Settings, profile: KidsSettings): Settings {
  return { ...adult, ...normalizeMagicBalloonSettings(profile), preset: "custom", practiceId: "magic-balloon" };
}
