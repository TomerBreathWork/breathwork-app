import { expect, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };

for (const { width, height, opacity } of [
  { width: 375, height: 812, opacity: "0.35" },
  { width: 1280, height: 900, opacity: "0.48" },
]) {
  test(`the ${width}px library background paints before the app in both documents`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    let appPaused: Promise<void> | undefined;
    await page.route(/\/(?:assets\/[^/]+\.js|src\/main\.tsx)(?:\?.*)?$/, async route => {
      await appPaused;
      await route.continue();
    });

    await page.goto("./");
    await page.locator(".explore-choice").click();
    const settingsScenery = page.locator(".settings-scenery");
    await settingsScenery.evaluate((img: HTMLImageElement) => img.decode());
    const clip = { x: 0, y: 4, width: 8, height: 16 };
    const background = await page.screenshot({ clip });

    for (const [label, destination] of [
      [en.categoryKids, /\/kids\.html$/],
      [en.allPractices, /\/breathwork-app\/$/],
    ] as const) {
      let resume = () => {};
      appPaused = new Promise<void>(resolve => { resume = resolve; });
      const navigation = page.getByRole("button", { name: label, exact: true }).click();
      try {
        await page.waitForURL(destination, { waitUntil: "commit" });
        await expect(page.locator(".app-page")).toHaveCount(0);
        await expect(settingsScenery).toHaveAttribute("src", "/breathwork-app/media/backgrounds/3.webp");
        await expect(settingsScenery).toHaveCSS("opacity", opacity);
        await settingsScenery.evaluate((img: HTMLImageElement) => img.decode());
        expect(await page.screenshot({ clip })).toEqual(background);
      } finally {
        appPaused = undefined;
        resume();
        await navigation;
      }
      await expect(page.locator(".practice-list")).toBeVisible();
      await expect(page.locator(".scenery")).toHaveCount(0);
      expect(await page.screenshot({ clip })).toEqual(background);
      if (label === en.categoryKids) {
        await page.locator('[data-practice="flower-candle"]').click();
        await expect(settingsScenery).toHaveCSS("opacity", "0.18");
        await page.locator(".discovery-back").click();
        await expect(settingsScenery).toHaveCSS("opacity", opacity);
      }
    }
  });
}

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`library switches hold the previous view only when motion is allowed (${reducedMotion})`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => {
      window.addEventListener("pagereveal", ({ viewTransition }) => {
        const root = document.documentElement;
        if (!viewTransition) {
          root.dataset.librarySnapshot = "none";
          return;
        }
        void viewTransition.ready.then(() => {
          const snapshot = document.getAnimations().find(animation =>
            animation instanceof CSSAnimation && animation.animationName === "library-snapshot-timeout");
          root.dataset.librarySnapshot = snapshot ? "held" : "none";
        }, () => { root.dataset.librarySnapshot = "none"; });
      });
    });
    let appPaused: Promise<void> | undefined;
    await page.route(/\/(?:assets\/[^/]+\.js|src\/main\.tsx)(?:\?.*)?$/, async route => {
      await appPaused;
      await route.continue();
    });
    await page.goto("./");
    test.skip(!await page.evaluate(() => "onpagereveal" in window && CSS.supports("selector(:active-view-transition-type(library-switch))")),
      "This browser does not support typed cross-document transitions.");
    await page.locator(".explore-choice").click();
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-library-snapshot", "none");

    for (const [label, destination] of [
      [en.categoryKids, /\/kids\.html$/],
      [en.allPractices, /\/breathwork-app\/$/],
    ] as const) {
      let resume = () => {};
      appPaused = new Promise<void>(resolve => { resume = resolve; });
      const navigation = page.getByRole("button", { name: label, exact: true }).click();
      try {
        await page.waitForURL(destination, { waitUntil: "commit" });
        await expect(root).toHaveAttribute("data-library-snapshot", reducedMotion === "reduce" ? "none" : "held");
        await expect(page.locator(".app-page")).toHaveCount(0);
      } finally {
        appPaused = undefined;
        resume();
        await navigation;
      }
      await expect(page.locator(".practice-list")).toBeVisible();
      await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute("aria-pressed", "true");
      if (reducedMotion === "no-preference") {
        await expect(root).toHaveAttribute("data-library-ready", "");
        await page.waitForFunction(() => !document.getAnimations().some(animation =>
          animation instanceof CSSAnimation && animation.animationName.startsWith("library-snapshot-")));
      }
    }
  });
}

test("a library tap responds before navigation and the logo is ready before the reveal", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  let feedback: { label: string; pressed: string | null; busy: string | null } | undefined;
  await page.exposeFunction("reportLibraryFeedback", (value: typeof feedback) => { feedback = value; });
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const button = document.querySelector(".category-filters button[data-pending]");
      if (!button) return;
      void (window as unknown as { reportLibraryFeedback: (value: object) => Promise<void> }).reportLibraryFeedback({
        label: button.textContent?.trim(),
        pressed: button.getAttribute("aria-pressed"),
        busy: button.closest(".category-filters")?.getAttribute("aria-busy"),
      });
    });
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ["data-pending"] });
  });
  let documentPaused: Promise<void> | undefined;
  let logoPaused: Promise<void> | undefined;
  await page.route(/\/breathwork-app\/(?:kids\.html)?$/, async route => {
    if (route.request().isNavigationRequest()) await documentPaused;
    await route.continue();
  });
  await page.route("**/brand/header-logo.webp", async route => {
    await logoPaused;
    await route.continue();
  });
  await page.goto("./");
  test.skip(!await page.evaluate(() => CSS.supports("selector(:active-view-transition-type(library-switch))")),
    "This browser does not support typed cross-document transitions.");
  await page.locator(".explore-choice").click();

  for (const label of [en.categoryKids, en.allPractices]) {
    let resumeDocument = () => {};
    let resumeLogo = () => {};
    documentPaused = new Promise<void>(resolve => { resumeDocument = resolve; });
    logoPaused = new Promise<void>(resolve => { resumeLogo = resolve; });
    const button = page.getByRole("button", { name: label, exact: true });
    const activation = button.click({ noWaitAfter: true });
    try {
      await expect.poll(() => feedback).toEqual({ label, pressed: "false", busy: "true" });
      documentPaused = undefined;
      resumeDocument();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".brand-mark")).toHaveJSProperty("naturalWidth", 0);
      await expect(page.locator("html[data-library-ready]")).toHaveCount(0);
    } finally {
      documentPaused = undefined;
      logoPaused = undefined;
      resumeDocument();
      resumeLogo();
      await activation;
    }
    await expect(page.locator("html")).toHaveAttribute("data-library-ready", "");
    await expect(page.locator(".brand-mark")).toHaveJSProperty("naturalHeight", 256);
    await expect(page.locator(".category-filters[aria-busy]")).toHaveCount(0);
    await page.waitForFunction(() => !document.getAnimations().some(animation =>
      animation instanceof CSSAnimation && animation.animationName.startsWith("library-snapshot-")));
  }
});
