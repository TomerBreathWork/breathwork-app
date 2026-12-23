export const kidsDocument = typeof document !== "undefined" &&
  (document.documentElement.dataset.breathFlow === "kids" || location.pathname.endsWith("/kids.html"));
