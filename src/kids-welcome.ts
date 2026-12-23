export const kidsWelcomeKey = "breath-flow-kids-welcome-v1";

export function hasReadKidsWelcome() {
  try { return localStorage.getItem(kidsWelcomeKey) === "1"; }
  catch { return false; }
}

export function rememberKidsWelcome() {
  try { localStorage.setItem(kidsWelcomeKey, "1"); }
  catch { /* The caller still remembers the choice for this visit. */ }
}
