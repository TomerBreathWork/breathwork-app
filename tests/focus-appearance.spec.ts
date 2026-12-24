import { preAcknowledgedStorage } from "./first-practice-fixture";
import { expect, test, type Locator, type Page } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import he from "../src/locales/he.json" with { type: "json" };
import ja from "../src/locales/ja.json" with { type: "json" };
import { kidsWelcomeKey } from "../src/kids-welcome";

type Input = "mouse" | "touch" | "keyboard";

async function activate(control: Locator, input: Input) {
  if (input === "touch") await control.tap();
  else if (input === "keyboard") await control.press("Enter");
  else await control.click();
}

async function announced(target: Locator) {
  await expect(target).toBeFocused();
  await expect(target).toHaveAttribute("tabindex", "-1");
  await expect(target).toHaveCSS("outline-style", "none");
}

async function keyboardOutline(target: Locator) {
  await expect(target).toBeFocused();
  await expect(target).toHaveCSS("outline-style", "solid");
}

async function prepareAndBreathe(page: Page, input: Input, start: Locator) {
  await activate(start, input);
  const session = page.locator(".session-panel");
  const circle = session.locator(".breath-circle");
  await expect(circle).toHaveAttribute("data-phase", "preparation");
  await announced(session);
  await page.clock.runFor(3200);
  await expect(circle).toHaveAttribute("data-phase", "0");
  await announced(session);
}

test.use({ storageState: preAcknowledgedStorage, viewport: { width: 375, height: 812 } });
test.describe.configure({ mode: "parallel" });

for (const input of ["mouse", "touch", "keyboard"] as const) {
  test.describe(input, () => {
    test.use({ hasTouch: input === "touch", isMobile: input === "touch" });

    for (const [language, t] of Object.entries({ he, en, ja })) {
      test(`${language}: static focus is unobtrusive across adult and Kids views`, async ({ page }) => {
        test.setTimeout(120_000);
        await page.clock.install();
        await page.addInitScript(language => {
          localStorage.setItem("breath-flow-language", language);
          if (!localStorage.getItem("still-settings")) {
            localStorage.setItem("still-settings", JSON.stringify({ sound: "silent", minutes: 1 }));
          }
          for (const id of ["flower-candle", "bee", "magic-balloon"]) {
            localStorage.setItem(`breath-flow-${id}-introduction`, JSON.stringify({ version: 1, he: { enabled: false } }));
          }
        }, language);
        await page.goto("./");
        await expect(page.locator(".home-welcome")).toBeVisible();
        await expect(page.locator(".home-welcome")).not.toBeFocused();
        const notice = page.locator(".analytics-notice");
        await expect(notice.getByRole("heading")).toBeVisible();
        await expect(notice.getByRole("heading")).not.toBeFocused();

        if (input === "keyboard") {
          await page.keyboard.press("Tab");
          await keyboardOutline(page.locator(".analytics-preferences"));
        }
        const ownPolicy = notice.locator(".analytics-policy-link");
        await activate(ownPolicy, input);
        const dialog = page.getByRole("dialog");
        await announced(dialog.getByRole("heading", { name: t.privacyDocument, exact: true }));
        await activate(dialog.getByRole("button", { name: t.backToConsent, exact: true }), input);
        await expect(ownPolicy).toBeFocused();
        if (input === "keyboard") {
          await page.keyboard.press("Tab");
          await keyboardOutline(notice.getByRole("link"));
        }
        await activate(notice.locator(".analytics-close"), input);

        await activate(page.getByRole("button", { name: t.howToUse, exact: true }), input);
        const closeHelp = dialog.getByRole("button", { name: t.close, exact: true });
        await announced(dialog.getByRole("heading", { name: t.helpTitle, exact: true }));
        if (input === "keyboard") {
          await page.keyboard.press("Tab");
          await keyboardOutline(closeHelp);
          await page.keyboard.press("Tab");
          await keyboardOutline(dialog.locator(".help-body"));
        }
        const footer = dialog.getByRole("navigation", { name: t.appDocuments, exact: true });
        for (const [id, name] of [["privacy", t.privacyDocument], ["terms", t.termsDocument], ["accessibility", t.accessibilityDocument]]) {
          await activate(footer.locator(`[data-document="${id}"]`), input);
          await announced(dialog.getByRole("heading", { name, exact: true }));
          await activate(dialog.getByRole("button", { name: t.backToHelp, exact: true }), input);
          await expect(footer.locator(`[data-document="${id}"]`)).toBeFocused();
        }
        await activate(closeHelp, input);

        const coherent = page.locator('[data-home-choice="coherent"]');
        await activate(coherent, input);
        await announced(page.locator(".selected-practice-heading h2"));
        const change = page.locator(".choose-another");
        if (input === "keyboard") {
          await page.keyboard.press("Tab");
          await keyboardOutline(change);
          await page.locator("#phase-value-0").focus();
          await keyboardOutline(page.locator("#phase-value-0"));
        }
        await activate(change, input);
        await expect(coherent).toBeFocused();
        await activate(coherent, input);
        await page.locator("#duration").fill("1");
        await page.locator("#duration").blur();
        await prepareAndBreathe(page, input, page.locator(".start-button"));
        await page.clock.fastForward(66_000);
        await page.clock.runFor(32);
        await expect(page.locator(".session-panel .primary-control")).toHaveText(t.back);
        await announced(page.locator(".session-panel"));
        await activate(page.locator(".session-panel .primary-control"), input);
        await announced(page.locator(".settings-panel"));

        await activate(page.locator(".explore-choice"), input);
        const library = page.locator(".discovery-heading h2");
        await announced(library);
        for (const category of [t.categoryCalm, t.categoryFocus, t.allPractices]) {
          const filter = page.getByRole("button", { name: category, exact: true });
          await activate(filter, input);
          await expect(filter).toHaveAttribute("aria-pressed", "true");
          await expect(library).toHaveCSS("outline-style", "none");
        }
        await activate(page.locator('[data-practice="box"]'), input);
        await announced(page.locator(".practice-details .discovery-heading h2"));
        await activate(page.locator(".discovery-back"), input);
        await announced(library);

        const kids = page.getByRole("button", { name: t.categoryKids, exact: true });
        await activate(kids, input);
        await expect(page).toHaveURL(/\/kids\.html$/);
        const parent = page.getByRole("dialog", { name: t.kidsWelcomeTitle, exact: true });
        expect(await page.evaluate(key => localStorage.getItem(key), kidsWelcomeKey)).toBeNull();
        await announced(parent.getByRole("heading"));
        if (input === "keyboard") {
          await page.keyboard.press("Tab");
          await keyboardOutline(parent.getByRole("button", { name: t.goBack, exact: true }));
        }
        await activate(parent.getByRole("button", { name: t.kidsWelcomeAccept }), input);
        await expect(parent).toHaveCount(0);
        expect(await page.evaluate(key => localStorage.getItem(key), kidsWelcomeKey)).toBe("1");
        await activate(page.getByRole("button", { name: t.allPractices, exact: true }), input);
        await expect(page).not.toHaveURL(/\/kids\.html$/);
        await activate(kids, input);
        await expect(page).toHaveURL(/\/kids\.html$/);
        await announced(library);
        await expect(parent).toHaveCount(0);

        for (const id of ["flower-candle", "bee-breathing", "magic-balloon"]) {
          await activate(page.locator(`[data-practice="${id}"]`), input);
          const detail = page.locator(`[data-practice-detail="${id}"]`);
          await announced(detail);
          const settings = detail.locator(".kids-practice-settings");
          const summary = settings.locator("summary");
          await activate(summary, input);
          await expect(settings).toHaveJSProperty("open", true);
          if (input === "keyboard") await keyboardOutline(summary);
          await prepareAndBreathe(page, input, detail.locator(".start-button"));
          await activate(page.getByRole("button", { name: t.stop, exact: true }), input);
          await expect(detail).toBeVisible();
          await activate(detail.locator(".discovery-back"), input);
          await announced(library);
        }
      });
    }
  });
}
