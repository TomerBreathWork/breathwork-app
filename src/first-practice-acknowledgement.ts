export const firstPracticeKey = "breath-flow-first-practice-v1";
export const firstPracticeValue = "1";

let acknowledgedForThisDocument = false;

export function hasFirstPracticeAcknowledgement() {
  if (acknowledgedForThisDocument) return true;
  try { return localStorage.getItem(firstPracticeKey) === firstPracticeValue; }
  catch { return false; }
}

export function rememberFirstPracticeAcknowledgement() {
  try {
    localStorage.setItem(firstPracticeKey, firstPracticeValue);
    if (localStorage.getItem(firstPracticeKey) === firstPracticeValue) return;
  } catch { /* The explicit choice still applies to this document. */ }
  acknowledgedForThisDocument = true;
}

export function clearTemporaryFirstPracticeAcknowledgement() {
  acknowledgedForThisDocument = false;
}
