import { firstPracticeKey, firstPracticeValue } from "../src/first-practice-acknowledgement";

// Start other feature tests with only the practice guide already accepted.
export const preAcknowledgedStorage = {
  cookies: [],
  origins: [{ origin: "http://127.0.0.1:5174", localStorage: [{ name: firstPracticeKey, value: firstPracticeValue }] }],
};
