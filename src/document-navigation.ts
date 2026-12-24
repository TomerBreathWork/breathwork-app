import { kidsDocument } from "./document-section";
import { chooser, navigationKey, readEntry, readSetupScreen, type Screen, type SetupScreen } from "./navigation";
import { getPractice } from "./practices";

const entryKey = "breathFlowDocumentEntry";
const transferKey = "breath-flow-document-transfer";
export const kidsLibrary = { name: "library", filter: "kids" } as const;
export const isKidsScreen = (view: Screen) => {
  const setup = view.name === "session" ? view.returnTo : view;
  return setup.name === "library" ? setup.filter === "kids" :
    setup.name === "details" && getPractice(setup.id)?.audience === "kids";
};
export const withinDocument = (view: Screen) => isKidsScreen(view) === kidsDocument;

function kidsLink(): SetupScreen | undefined {
  const segment = location.hash.slice(1);
  if (segment === "kids") return kidsLibrary;
  const id = segment.replace(/^details\//, "");
  const practice = getPractice(id);
  if (practice?.audience === "kids") return { name: "details", id: practice.id };
}

export function crossDocument(view: SetupScreen, replace: boolean, backSteps: number, prototype = false) {
  try {
    sessionStorage.setItem(transferKey, JSON.stringify({ view, backSteps, at: Date.now() }));
  } catch { /* The destination still has a safe library or Home fallback. */ }
  const target = import.meta.env.BASE_URL + (isKidsScreen(view) ? "kids.html" : "");
  const path = prototype ? target + "?prototype=flower-candle" : target;
  if (view.name === "library" && document.querySelector(".practice-list")) {
    const destination = new URL(path, location.origin).href;
    window.addEventListener("pageswap", event => {
      if (event.activation?.entry?.url !== destination) return;
      const transition = event.viewTransition;
      transition?.types?.add("library-switch");
      void transition?.ready.catch(() => {});
    }, { once: true });
  }
  if (replace) location.replace(path);
  else location.assign(path);
}

export function documentNavigation() {
  const type = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type;
  const saved = readEntry(history.state?.[navigationKey]);
  let transfer: { view?: unknown; backSteps?: unknown; at?: unknown } | undefined;
  try {
    const raw = sessionStorage.getItem(transferKey);
    if (raw) {
      sessionStorage.removeItem(transferKey);
      if (type !== "reload" && type !== "back_forward") transfer = JSON.parse(raw);
    }
  } catch { /* Bad or unavailable storage is equivalent to opening a direct link. */ }
  const view = readSetupScreen(transfer?.view);
  const hasTransfer = view && withinDocument(view) && typeof transfer?.at === "number" &&
    Math.abs(Date.now() - transfer.at) < 60_000;
  // The Kids entry's validated state is already scoped to this history item.
  // Use it even when the browser doesn't expose a navigation timing entry.
  const existing = (kidsDocument || type === "back_forward" || !type) &&
    saved && withinDocument(saved.view) ? saved : undefined;
  const steps = hasTransfer ? transfer?.backSteps : history.state?.[entryKey];
  const backSteps = steps === 1 || steps === 2 ? steps : 0;
  const link = kidsLink();
  const legacy = !kidsDocument && saved && isKidsScreen(saved.view) ?
    saved.view.name === "session" ? saved.view.returnTo : saved.view : undefined;
  if (!kidsDocument && (legacy || link)) return { redirect: legacy ?? link, backSteps };
  const initial = kidsDocument ? link ?? kidsLibrary : chooser;
  // The handoff and fragment are consumed before any third-party code can run.
  if (hasTransfer || (kidsDocument && location.hash)) {
    const state = hasTransfer ? { [entryKey]: backSteps } : history.state;
    history.replaceState(state, "", location.pathname + location.search);
  }
  const switchingLibraries = hasTransfer && view.name === "library";
  return { existing, initial: hasTransfer ? view : initial, backSteps, switchingLibraries };
}
