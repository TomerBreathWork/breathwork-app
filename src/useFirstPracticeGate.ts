import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  clearTemporaryFirstPracticeAcknowledgement,
  hasFirstPracticeAcknowledgement,
  rememberFirstPracticeAcknowledgement,
} from "./first-practice-acknowledgement";
import type { Screen } from "./navigation";
import type { Settings } from "./settings";

export type RequestPracticeStart = (start?: () => void) => void;

export function useFirstPracticeGate(screen: Screen, settings: Settings, canStart: boolean, start: () => void) {
  const pending = useRef<{ screen: Screen; settings: Settings } | null>(null);
  const [open, setOpen] = useState(false);
  const cancel = useCallback(() => {
    if (!pending.current) return;
    pending.current = null;
    setOpen(false);
  }, []);

  useLayoutEffect(() => {
    const attempt = pending.current;
    if (attempt && (attempt.screen !== screen || attempt.settings !== settings || !canStart)) cancel();
  }, [screen, settings, canStart, cancel]);

  useLayoutEffect(() => {
    const leave = () => {
      clearTemporaryFirstPracticeAcknowledgement();
      cancel();
    };
    window.addEventListener("popstate", cancel);
    window.addEventListener("hashchange", cancel);
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("popstate", cancel);
      window.removeEventListener("hashchange", cancel);
      window.removeEventListener("pagehide", leave);
    };
  }, [cancel]);

  const request: RequestPracticeStart = (proceed = start) => {
    if (!canStart || pending.current || document.hidden) return;
    if (hasFirstPracticeAcknowledgement()) {
      proceed();
      return;
    }
    pending.current = { screen, settings };
    setOpen(true);
  };

  function confirm() {
    const attempt = pending.current;
    if (!attempt) return;
    cancel();
    if (!canStart || attempt.screen !== screen || attempt.settings !== settings || document.hidden) return;
    rememberFirstPracticeAcknowledgement();
    start();
  }

  return { open, request, confirm, cancel };
}
