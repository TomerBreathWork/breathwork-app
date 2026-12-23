import { CompactLabel } from "./CompactLabel";
import type { BreathingRoute } from "../practices";
import type { ReactNode } from "react";
import type { Language, Translator } from "../i18n";
import { clockText } from "../settings";
import type { SessionStatus } from "../useBreathingSession";
import { BreathingCircle } from "./BreathingCircle";
import { Icon } from "./Icons";
interface Props {
  t: Translator;
  circle?: ReactNode;
  status: Exclude<SessionStatus, "idle">;
  phase: {
    index: number;
    progress: number;
    remaining: number;
    duration: number;
  };
  remaining: number;
  preparing: boolean;
  preparationProgress?: number;
  quietTransition?: boolean;
  language: Language;
  routes: { inhale: BreathingRoute; exhale: BreathingRoute };
  restart: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  advanced: ReactNode;
  muted: boolean;
  onMute: () => void;
}
export function SessionPanel({
  t,
  circle,
  status,
  phase,
  remaining,
  preparing,
  preparationProgress,
  quietTransition = false,
  language,
  routes,
  restart,
  pause,
  resume,
  stop,
  advanced,
  muted,
  onMute,
}: Props) {
  return (
    <main
      tabIndex={-1}
      className="session-panel"
      aria-label={t("sessionLabel")}
      aria-busy={preparing}
    >
      <div className="practice">
        <p className="session-intro">{t("intro")}</p>
        <div className="breathing-interface">
          {circle ?? <BreathingCircle
            t={t}
            status={status}
            phase={phase}
            preparationProgress={preparationProgress}
            language={language}
            routes={routes}
            quietTransition={quietTransition}
          />}
          <button
            className="practice-mute"
            type="button"
            aria-label={t(muted ? "unmute" : "mute")}
            aria-pressed={muted}
            onClick={onMute}
          >
            <Icon name={muted ? "mute" : "sound"} />
          </button>
        </div>
        <p className="phase-guidance">
          {quietTransition && status === "running" ? "" : t(
            status === "completed"
              ? "completeMessage"
              : status === "paused"
                ? "pausedHint"
                : preparationProgress !== undefined
                  ? "preparationHint"
                  : phase.index === 0
                    ? "inhaleHint"
                    : phase.index === 2
                      ? "exhaleHint"
                      : "holdHint",
          )}
        </p>
        <div className="remaining">
          <span
            className="remaining-value"
            dir="ltr"
            role="timer"
            aria-label={t("sessionTimer")}
          >
            {clockText(Math.ceil(Math.max(0, remaining)))}
          </span>
          <span>{t("remaining")}</span>
        </div>
        <div className="session-controls">
          <button className="side-button" onClick={restart}>
            <Icon name="restart" />
            <CompactLabel>{t("restart")}</CompactLabel>
          </button>
          {status === "completed" ? (
            <button className="primary-control" onClick={stop}>
              <CompactLabel>{t("back")}</CompactLabel>
            </button>
          ) : (
            <button
              className="primary-control"
              onClick={status === "running" ? pause : resume}
            >
              <Icon name={status === "running" ? "pause" : "play"} />
              <CompactLabel>{t(status === "running" ? "pause" : "resume")}</CompactLabel>
            </button>
          )}
          <button className="side-button" onClick={stop}>
            <Icon name="stop" />
            <CompactLabel>{t("stop")}</CompactLabel>
          </button>
        </div>
      </div>
      <div hidden data-retained-advanced>{advanced}</div>
    </main>
  );
}
