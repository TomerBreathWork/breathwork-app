import { useId, useLayoutEffect, useRef } from "react";
import type { Translator } from "../i18n";

export function KidsWelcomeDialog({ t, accept, back }: { t: Translator; accept: () => void; back: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId(), description = useId();
  useLayoutEffect(() => {
    const node = ref.current!;
    const trigger = document.activeElement as HTMLElement | null;
    node.showModal();
    node.querySelector("h2")?.focus();
    return () => {
      node.close();
      trigger?.focus({ preventScroll: true });
    };
  }, []);

  return <dialog ref={ref} className="help-dialog kids-welcome" aria-labelledby={title} aria-describedby={description}
    onCancel={event => { event.preventDefault(); back(); }}
    onKeyDown={event => {
      if (event.key !== "Tab") return;
      const controls = ref.current!.querySelectorAll<HTMLElement>("button, [tabindex='0']");
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }}>
    <header className="help-header">
      <h2 id={title} tabIndex={-1}>{t("kidsWelcomeTitle")}</h2>
      <button type="button" onClick={back}>{t("goBack")}</button>
    </header>
    <div className="help-body" tabIndex={0}>
      <div id={description}>
        <p>{t("kidsWelcomeIntro")}</p>
        <p>{t("kidsWelcomeParent")}</p>
        <p>{t("kidsWelcomeComfort")}</p>
      </div>
      <button type="button" className="start-button" onClick={accept}>{t("kidsWelcomeAccept")}</button>
    </div>
  </dialog>;
}
