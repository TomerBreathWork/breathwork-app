import { useEffect, useState, type ComponentProps } from "react";
import type { Translator } from "../i18n";
import { magicBalloonSize, magicBalloonTransition } from "../magic-balloon";
import { PREPARATION_MS } from "../preparation";
import type { BeeSession } from "./BeeSession";
import { BreathingCircle } from "./BreathingCircle";
import { MagicBalloonLayers, MagicBalloonSky } from "./MagicBalloonArtwork";
import { SessionPanel } from "./SessionPanel";

const routes = { inhale: "nose", exhale: "mouth" } as const;
const reducedMotion = "(prefers-reduced-motion: reduce)";

export function MagicBalloonSession({
  t, language, session, restart, stop, onMute, muted,
}: ComponentProps<typeof BeeSession>) {
  const [reduced, setReduced] = useState(() => matchMedia(reducedMotion).matches);
  useEffect(() => {
    const query = matchMedia(reducedMotion);
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  if (session.status === "idle") return null;
  const preparation = session.inPreparation ? session.preparationElapsed / PREPARATION_MS : undefined;
  const quietTransition = preparation === undefined && magicBalloonTransition(session.phase.index);
  const guidance: Translator = (key, values) => key === "intro" ? t("magicBalloonTitle")
    : key === "inhaleHint" ? t("kidsNose") : key === "exhaleHint" ? t("kidsMouth") : t(key, values);
  const circle = <div className="kids-circle magic-balloon-circle">
    <BreathingCircle t={t} language={language} status={session.status} phase={session.phase}
      preparationProgress={preparation} routes={routes} quietTransition={quietTransition}
      backdrop={<MagicBalloonSky />}
      foreground={<MagicBalloonLayers size={magicBalloonSize(session.phase, reduced)} />} />
  </div>;
  return <>
    <SessionPanel t={guidance} language={language} status={session.status} phase={session.phase} routes={routes}
      remaining={(session.end - session.elapsed) / 1000} preparing={session.preparing}
      preparationProgress={preparation} quietTransition={quietTransition} circle={circle}
      restart={restart} stop={stop} pause={session.pause} resume={() => void session.resume()}
      muted={muted} onMute={onMute} advanced={null} />
    <progress className="kids-progress" aria-label={t("kidsProgress")} max={session.end} value={session.elapsed} />
  </>;
}
