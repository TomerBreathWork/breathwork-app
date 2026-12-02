import { useEffect, useRef } from "react";
import type { Language, Translator } from "../i18n";
import type { Settings } from "../settings";
import { magicBalloonLimits } from "../magic-balloon";
import { useRecordedIntroduction } from "../useRecordedIntroduction";
import { CompactLabel } from "./CompactLabel";
import { SessionLength } from "./BreathingControls";
import { Icon } from "./Icons";
import { MagicBalloonStill } from "./MagicBalloonArtwork";
import { RecordedIntroductionControls } from "./RecordedIntroductionControls";

export function MagicBalloonIntroduction({
  t, language, settings, patch, start, back, preparing, onNarrationBusy, unlockAudio,
}: {
  t: Translator;
  language: Language;
  settings: Settings;
  patch: (value: Partial<Settings>) => void;
  start: () => void;
  back: () => void;
  preparing: boolean;
  onNarrationBusy: (value: boolean) => void;
  unlockAudio: () => void;
}) {
  const primary = useRef<HTMLButtonElement>(null);
  const narration = useRecordedIntroduction(language, start, onNarrationBusy, unlockAudio, "magic-balloon");
  const { controller } = narration;
  useEffect(() => {
    if (language === "he") controller.playOnFirstVisit();
  }, [controller, language]);

  return <main className="discovery-panel glass-panel kids-details magic-balloon-details settings-panel"
    data-practice-detail="magic-balloon" data-narrating={narration.active}
    data-narration-paused={narration.status === "paused"} aria-label={t("magicBalloonTitle")} tabIndex={-1}>
    <div className="discovery-heading">
      <button type="button" className="text-button discovery-back" onClick={() => { controller.cancel(); back(); }}>
        {t("goBack")}
      </button>
      <h2 id="magic-balloon-introduction-title" tabIndex={-1}>{t("magicBalloonTitle")}</h2>
    </div>
    <div className="discovery-scroll kids-intro-content" role="region"
      aria-labelledby="magic-balloon-introduction-title" tabIndex={0}>
      <section className="kids-step magic-balloon-child">
        <MagicBalloonStill />
        <div>
          <h3>{t("magicBalloonChildrenTitle")}</h3>
          <p>{t("magicBalloonChildrenBody")}</p>
        </div>
      </section>
      <RecordedIntroductionControls narration={narration} t={t} primary={primary} />
      <div className="magic-balloon-overview" hidden={narration.active}>
        <details className="kids-parent-information">
          <summary>{t("magicBalloonParentsTitle")}</summary>
          <p>{t("magicBalloonParentsBody")}</p>
          <p>{t("magicBalloonParentsSettings")}</p>
          <p><strong>{t("magicBalloonComfort")}</strong></p>
        </details>
        <p className="kids-settings-summary">
          {t("kidsSummary", { inhale: settings.rhythm[0], exhale: settings.rhythm[2], minutes: settings.minutes })}
        </p>
        <details className="kids-practice-settings">
          <summary>{t("kidsSettings")}</summary>
          {([0, 2] as const).map(index => {
            const { min, max } = magicBalloonLimits[index];
            const id = `magic-balloon-phase-${index}`;
            return <div className="magic-balloon-duration" key={index}>
              <label htmlFor={id}>
                {t(index === 0 ? "kidsRhythm" : "magicBalloonExhaleTime")}
                <output dir="ltr">{settings.rhythm[index]} {t("seconds")}</output>
              </label>
              <input id={id} type="range" min={min} max={max} step={1} value={settings.rhythm[index]}
                onChange={event => {
                  const rhythm: Settings["rhythm"] = [...settings.rhythm];
                  rhythm[index] = Number(event.target.value);
                  patch({ rhythm });
                }} />
              <div className="kids-range-scale" aria-hidden="true">
                <span>{min} {t("seconds")}</span><span>{max} {t("seconds")}</span>
              </div>
            </div>;
          })}
          <SessionLength t={t} settings={settings} patch={patch} />
        </details>
      </div>
    </div>
    <button ref={primary} type="button" className="start-button" disabled={!narration.active && preparing}
      onClick={narration.active ? controller.skip : narration.status === "error" ? controller.continueWithout : controller.start}>
      <Icon name="play" />
      <CompactLabel>{t(narration.active ? "kidsSkipIntroduction" : narration.status === "error" ? "kidsStartWithoutIntroduction" : "start")}</CompactLabel>
    </button>
  </main>;
}
