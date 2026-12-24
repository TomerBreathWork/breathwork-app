import { expect, test, type Page } from "@playwright/test";
import en from "../src/content/first-practice-v1/en.json" with { type: "json" };
import he from "../src/content/first-practice-v1/he.json" with { type: "json" };
import ja from "../src/content/first-practice-v1/ja.json" with { type: "json" };
import english from "../src/locales/en.json" with { type: "json" };
import {
  firstPracticeKey,
  firstPracticeValue,
} from "../src/first-practice-acknowledgement";
import { contactUrl } from "../src/links";

test.use({
  viewport: { width: 390, height: 844 },
  storageState: { cookies: [], origins: [{ origin: "http://127.0.0.1:5174", localStorage: [
    { name: "breath-flow-analytics-consent", value: "denied" },
  ] }] },
});

const guide = (page: Page) => page.locator(".first-practice-dialog");
const confirm = (page: Page) => guide(page).locator(".first-practice-confirm");
const practice = (page: Page) => page.locator(".session-panel");
const start = (page: Page) => page.locator("main .start-button");
const saved = (page: Page) => page.evaluate(key => localStorage.getItem(key), firstPracticeKey);
async function selectHome(page: Page, choice = "coherent") {
  await page.locator(`[data-home-choice="${choice}"]`).click();
}
async function readToEnd(page: Page) {
  await guide(page).locator(".first-practice-body").evaluate(node => node.scrollTop = node.scrollHeight);
  await expect(confirm(page)).toBeEnabled();
}

for (const copy of [he, en, ja] as const) {
  test(`${copy.lang}: approved guide, explicit confirmation and one direct practice start`, async ({ page }) => {
    await page.addInitScript(language => {
      if (!localStorage.getItem("breath-flow-language")) localStorage.setItem("breath-flow-language", language);
    }, copy.lang);
    await page.goto("./");
    await selectHome(page);
    await expect(guide(page)).toHaveCount(0);
    await start(page).click();
    const dialog = page.getByRole("dialog", { name: copy.title });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("lang", copy.lang);
    await expect(dialog).toHaveAttribute("dir", copy.dir);
    await expect(dialog).toHaveAccessibleDescription(copy.readHint);
    await expect(dialog.getByRole("heading", { level: 2 })).toBeFocused();
    await expect(dialog.locator(".first-practice-header > p")).toHaveCSS("font-style", "italic");
    await expect(dialog.locator(".first-practice-content > p").first()).toHaveText(copy.intro[0]);
    for (const section of copy.sections) {
      const part = dialog.getByRole("region", { name: section.title, exact: true });
      if (section.steps) await expect(part.locator("ol li")).toHaveText(section.steps);
      if (section.paragraphs) {
        await expect(part.locator("p")).toHaveText([...section.paragraphs, ...(section.signature ? [section.signature] : [])]);
      }
    }
    expect(await dialog.locator(".first-practice-footer").textContent()).toBe(copy.footer);
    await expect(confirm(page)).toBeDisabled();
    await confirm(page).dispatchEvent("click");
    await expect(practice(page)).toHaveCount(0);
    expect(await saved(page)).toBeNull();
    await readToEnd(page);
    expect(await saved(page)).toBeNull();

    const historyLength = await page.evaluate(() => history.length);
    await confirm(page).evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
    await expect(guide(page)).toHaveCount(0);
    await expect(practice(page)).toBeVisible();
    expect(await saved(page)).toBe(firstPracticeValue);
    expect(await page.evaluate(() => history.length)).toBe(historyLength + 1);
    expect(await page.evaluate(() => history.state.breathFlowNavigation.draft.practiceId)).toBe("coherent");
  });
}

test("Back, Escape, browser Back and Forward discard a pending exercise and restore a fresh guide", async ({ page }) => {
  await page.goto("./");
  await selectHome(page, "custom");
  await start(page).click();
  const back = guide(page).getByRole("button", { name: en.back, exact: true });
  await back.click();
  await expect(start(page)).toBeFocused();
  await start(page).click();
  await readToEnd(page);
  await back.click();
  expect(await saved(page)).toBeNull();
  await start(page).click();
  await expect(confirm(page)).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(guide(page)).toHaveCount(0);
  await expect(start(page)).toBeFocused();
  await page.locator(".explore-choice").click();
  await page.locator('[data-practice="box"]').click();
  await start(page).click();
  await expect(confirm(page)).toBeDisabled();
  await page.goBack();
  await expect(guide(page)).toHaveCount(0);
  await expect(page.locator(".practice-list")).toBeVisible();
  await page.goForward();
  await start(page).click();
  await expect(confirm(page)).toBeDisabled();
  expect(await saved(page)).toBeNull();
  await expect(practice(page)).toHaveCount(0);
  await readToEnd(page);
  await confirm(page).click();
  await expect(practice(page)).toBeVisible();
  expect(await page.evaluate(() => history.state.breathFlowNavigation.draft.practiceId)).toBe("box");
});

for (const id of ["flower-candle", "bee-breathing", "magic-balloon"] as const) {
  test(`direct Hebrew Kids link for ${id} preserves the parent gate and starts without pre-approval narration`, async ({ page }) => {
    const mediaStarts: string[] = [];
    await page.exposeFunction("recordFirstPracticeMedia", () => { mediaStarts.push("play"); });
    await page.addInitScript(() => {
      localStorage.setItem("breath-flow-language", "he");
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        void (window as unknown as { recordFirstPracticeMedia: () => Promise<void> }).recordFirstPracticeMedia();
        return play.call(this);
      };
    });
    await page.goto(`./kids.html#${id}`);
    await expect(page.locator(".kids-welcome")).toBeVisible();
    await page.locator(".kids-welcome .start-button").click();
    await expect(page.locator(`[data-practice-detail="${id}"]`)).toBeVisible();
    await start(page).click();
    await expect(guide(page)).toBeVisible();
    await expect(practice(page)).toHaveCount(0);
    expect(mediaStarts).toEqual([]);
    expect(await saved(page)).toBeNull();
    await readToEnd(page);
    await confirm(page).click();
    await expect(practice(page)).toBeVisible();
    expect(await page.evaluate(() => history.state.breathFlowNavigation.draft.practiceId)).toBe(id);
  });
}

test("acknowledgement survives reload, language and document changes, and clearing it brings back the guide", async ({ page }) => {
  await page.goto("./");
  await selectHome(page);
  await start(page).click();
  await readToEnd(page);
  await confirm(page).click();
  await expect(practice(page)).toBeVisible();
  await practice(page).getByRole("button", { name: english.stop, exact: true }).click();
  await page.locator(".language-picker select").selectOption("ja");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await page.goto("./kids.html#bee-breathing");
  await page.locator(".kids-welcome .start-button").click();
  await start(page).click();
  await expect(practice(page)).toBeVisible();
  await expect(guide(page)).toHaveCount(0);
  expect(await saved(page)).toBe(firstPracticeValue);
  await practice(page).locator(".session-controls .side-button").last().click();
  await expect(practice(page)).toHaveCount(0);
  await page.evaluate(key => localStorage.removeItem(key), firstPracticeKey);
  await page.goto("./kids.html?fresh=1#flower-candle");
  await start(page).click();
  await expect(guide(page)).toHaveAttribute("lang", "ja");
  await expect(confirm(page)).toBeDisabled();
  expect(await saved(page)).toBeNull();
});

test("storage failure allows this explicit start and requires acknowledgement again after a reload", async ({ page }) => {
  await page.addInitScript(key => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException("Unavailable", "QuotaExceededError");
      set.call(this, name, value);
    };
  }, firstPracticeKey);
  await page.goto("./");
  await selectHome(page);
  await start(page).click();
  await readToEnd(page);
  await confirm(page).click();
  await expect(practice(page)).toBeVisible();
  expect(await saved(page)).toBeNull();
  await practice(page).getByRole("button", { name: english.stop, exact: true }).click();
  await start(page).click();
  await expect(practice(page)).toBeVisible();
  await practice(page).getByRole("button", { name: english.stop, exact: true }).click();
  await page.reload();
  await selectHome(page);
  await start(page).click();
  await expect(guide(page)).toBeVisible();
  await expect(confirm(page)).toBeDisabled();
});

test("keyboard, enlarged text, resizing, existing Help documents and the existing contact destination", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 2200 });
  await page.goto("./");
  await selectHome(page);
  await start(page).press("Enter");
  await expect(confirm(page)).toBeEnabled();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await expect(confirm(page)).toBeDisabled();
  const scroll = guide(page).locator(".first-practice-body");
  await scroll.focus();
  await page.keyboard.press("End");
  await expect(confirm(page)).toBeEnabled();
  await expect(guide(page).getByRole("link", { name: "Contact me" })).toHaveAttribute("href", contactUrl(english.contactMessage, "en"));
  await guide(page).getByRole("button", { name: "How to use", exact: true }).click();
  const help = page.locator(".help-dialog").filter({ has: page.locator(".help-documents") });
  for (const name of [english.privacyDocument, english.termsDocument, english.accessibilityDocument]) {
    await expect(help.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await help.getByRole("button", { name: english.termsDocument, exact: true }).click();
  await expect(page.locator('[data-document-id="terms"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(guide(page)).toBeVisible();
  await expect(practice(page)).toHaveCount(0);
  expect(await saved(page)).toBeNull();
  await readToEnd(page);
  await confirm(page).press("Enter");
  await expect(practice(page)).toBeVisible();
});

test("the development-only Flower & Candle entry uses the same gate", async ({ page }) => {
  test.skip(process.env.PLAYWRIGHT_TEST_PRODUCTION === "1", "The prototype entry is development-only.");
  await page.addInitScript(() => localStorage.setItem("breath-flow-kids-welcome-v1", "1"));
  await page.goto("./?prototype=flower-candle");
  await expect(page).toHaveURL(/\/kids\.html\?prototype=flower-candle$/);
  await start(page).click();
  await expect(guide(page)).toBeVisible();
  await expect(practice(page)).toHaveCount(0);
  await readToEnd(page);
  await confirm(page).click();
  await expect(practice(page)).toBeVisible();
});

test.describe("production offline acknowledgement", () => {
  test.use({ serviceWorkers: "allow" });
  test.skip(process.env.PLAYWRIGHT_TEST_PRODUCTION !== "1", "Offline requires the production precache.");
  test("the complete first-practice guide can be read and accepted offline", async ({ page, context }) => {
    await page.goto("./");
    await expect(page.locator("[data-offline-status]")).toHaveAttribute("data-offline-status", "offlineReady", { timeout: 25000 });
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await context.setOffline(true);
    await page.reload();
    await selectHome(page);
    await start(page).click();
    await expect(guide(page)).toHaveAccessibleName(en.title);
    await expect(confirm(page)).toBeDisabled();
    await readToEnd(page);
    await confirm(page).click();
    await expect(practice(page)).toBeVisible();
    expect(await saved(page)).toBe(firstPracticeValue);
  });
});
