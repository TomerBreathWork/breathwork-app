import { expect, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import he from "../src/locales/he.json" with { type: "json" };
import ja from "../src/locales/ja.json" with { type: "json" };
import enContent from "../src/content/v1.0/en.json" with { type: "json" };
import heContent from "../src/content/v1.0/he.json" with { type: "json" };
import jaContent from "../src/content/v1.0/ja.json" with { type: "json" };
import { ANALYTICS_CONSENT_KEY, GA_MEASUREMENT_ID } from "../src/analytics";
import { publicationDate } from "../src/app-documents";
import { kidsWelcomeKey } from "../src/kids-welcome";

const production = process.env.PLAYWRIGHT_TEST_PRODUCTION === "1";
const supplied = { en: enContent, he: heContent, ja: jaContent };
test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 320, height: 568 }, hasTouch: true });

for (const [language, t] of Object.entries({ en, he, ja })) {
  test(`${language}: Kids welcome gates the category and direct card, restores focus, and persists locally`, async ({ page }) => {
    await page.addInitScript(language => localStorage.setItem("breath-flow-language", language), language);
    await page.goto("./");
    await page.locator(".analytics-close").click();
    await page.locator(".explore-choice").click();
    const category = page.getByRole("button", { name: t.categoryKids, exact: true });
    await category.press("Enter");
    const dialog = page.getByRole("dialog", { name: t.kidsWelcomeTitle });
    await expect(dialog.getByRole("heading")).toBeFocused();
    await expect(dialog.getByText(t.kidsWelcomeParent)).toBeVisible();
    const back = dialog.getByRole("button", { name: t.goBack, exact: true });
    await back.focus();
    await expect(back).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Shift+Tab");
    await expect(dialog.getByRole("button", { name: t.kidsWelcomeAccept })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(back).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(".discovery-heading h2")).toBeFocused();
    await expect(category).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(key => localStorage.getItem(key), kidsWelcomeKey)).toBeNull();
    await page.locator('[data-practice="magic-balloon"]').tap();
    await expect(dialog).toBeVisible();
    const title = dialog.getByRole("heading", { name: t.kidsWelcomeTitle, exact: true });
    await expect(title).toBeFocused();
    await expect(title).toHaveCSS("outline-style", "none");
    await expect(title).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".kids-details")).toHaveCount(0);
    await dialog.getByRole("button", { name: t.kidsWelcomeAccept }).press("Space");
    await expect(page.locator(".kids-details")).toBeVisible();
    expect(await page.evaluate(key => localStorage.getItem(key), kidsWelcomeKey)).toBe("1");
    await page.reload();
    await expect(page.locator(".kids-details")).toBeVisible();
    await page.locator(".discovery-back").click();
    await category.click();
    await expect(dialog).toHaveCount(0);
    await expect(category).toHaveAttribute("aria-pressed", "true");
    const label = page.locator(".discovery-back");
    await expect(label).toHaveText(t.goBack);
    expect((await label.boundingBox())?.width).toBeGreaterThanOrEqual(44);
  });

  test(`${language}: exact approved documents render in one dialog, with keyboard and consent preserved`, async ({ page, context }) => {
    const copy = supplied[language as keyof typeof supplied];
    const measurement: string[] = [];
    await context.route("https://www.googletagmanager.com/**", route => route.abort());
    await context.route("https://*.google-analytics.com/**", route => route.abort());
    page.on("request", request => { if (/googletagmanager|google-analytics/.test(request.url())) measurement.push(request.url()); });
    await page.addInitScript(language => localStorage.setItem("breath-flow-language", language), language);
    await page.goto("./");
    const notice = page.locator(".analytics-notice");
    await expect(notice.locator(".analytics-copy")).toHaveText(copy.ui.consentBody);
    await expect(notice.getByText(copy.ui.consentKids, { exact: true })).toBeVisible();
    const privacy = page.getByRole("button", { name: copy.ui.consentOwnPolicy, exact: true });
    await privacy.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveCount(1);
    await expect(dialog.getByRole("heading", { name: t.privacyDocument, exact: true })).toBeFocused();
    await dialog.getByRole("button", { name: t.backToConsent, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(privacy).toBeFocused();
    await expect(notice).toBeVisible();
    const help = page.getByRole("button", { name: t.howToUse, exact: true });
    await privacy.press("Enter");
    await dialog.getByRole("button", { name: t.close, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(help).toBeFocused();
    await expect(notice).toBeVisible();
    expect(await page.evaluate(key => localStorage.getItem(key), ANALYTICS_CONSENT_KEY)).toBeNull();
    expect(measurement).toEqual([]);
    await page.locator(".analytics-close").click();
    await help.press("Enter");
    await expect(dialog.getByRole("heading", { name: t.helpTitle, exact: true })).toBeVisible();
    const body = dialog.locator(".help-body");
    const footer = dialog.getByRole("navigation", { name: t.appDocuments, exact: true });
    await expect(footer.getByRole("button")).toHaveCount(3);
    await expect(body.locator("[data-document]")).toHaveCount(0);
    for (const link of await footer.getByRole("button").all()) await expect(link).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => { document.documentElement.style.fontSize = "32px"; });
    await expect(footer).toBeInViewport({ ratio: 1 });
    expect((await body.boundingBox())?.height).toBeGreaterThan(120);
    const footerBounds = await footer.boundingBox();
    const helpHeader = dialog.locator(".help-header");
    const helpHeaderBounds = await helpHeader.boundingBox();
    await body.press("End");
    await expect(body.getByText(t.helpContactBody, { exact: true })).toBeInViewport();
    expect(await footer.boundingBox()).toEqual(footerBounds);
    expect(await helpHeader.boundingBox()).toEqual(helpHeaderBounds);
    const helpScroll = await body.evaluate(element => element.scrollTop);
    expect(helpScroll).toBeGreaterThan(0);
    for (const id of ["privacy", "terms", "accessibility"] as const) {
      const source = copy[id];
      const link = footer.locator(`[data-document="${id}"]`);
      await link.press("Enter");
      await expect(dialog.getByRole("heading", { name: source.title, exact: true })).toBeFocused();
      await expect(footer).toHaveCount(0);
      expect(await body.evaluate(element => element.scrollTop)).toBe(0);
      const article = dialog.locator(`article[data-document-id="${id}"]`);
      await expect(article).toHaveAttribute("dir", copy.direction);
      await expect(article).toHaveAttribute("lang", language);
      expect(await article.locator("h3").allTextContents()).toEqual(source.sections.map(section => section.heading));
      expect(await article.locator("p:not(:has(time))").allTextContents()).toEqual([source.intro, ...source.sections.flatMap(section => section.paragraphs)]);
      const date = article.locator("time");
      await expect(date).toHaveAttribute("datetime", publicationDate);
      await expect(date).toHaveText(new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: "UTC" })
        .format(new Date(publicationDate)));
      await expect(article).not.toContainText("{{PUBLICATION_DATE}}");
      expect(await dialog.locator(".help-body").evaluate(body => body.scrollWidth <= body.clientWidth + 1)).toBe(true);
      const back = helpHeader.getByRole("button", { name: t.backToHelp, exact: true });
      const close = helpHeader.getByRole("button", { name: t.close, exact: true });
      const headerBounds = await helpHeader.boundingBox();
      await expect(back.locator("svg")).toHaveCSS("transform",
        language === "he" ? "matrix(0, -1, 1, 0, 0, 0)" : "matrix(0, 1, -1, 0, 0, 0)");
      await body.press("End");
      await expect.poll(() => body.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
      expect(await helpHeader.boundingBox()).toEqual(headerBounds);
      await expect(back).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
      const contact = article.locator("a[href^='tel:']");
      await expect(contact).toBeInViewport();
      await expect(article.locator("a[href^='mailto:']")).toHaveCount(1);
      if (id === "privacy") {
        await expect(article.locator("a[target='_blank']")).toHaveCount(5);
        expect(await article.locator("a[href^='https:']").evaluateAll(links => links.every(link => Boolean(link.getAttribute("aria-label"))))).toBe(true);
      }
      await back.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(contact).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(back).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();
      await back.press("Space");
      await expect(link).toBeFocused();
      expect(await body.evaluate(element => element.scrollTop)).toBe(helpScroll);
    }
    await page.keyboard.press("Escape");
    await expect(help).toBeFocused();
    expect(await page.evaluate(key => localStorage.getItem(key), ANALYTICS_CONSENT_KEY)).toBe("denied");
    expect(measurement).toEqual([]);
  });
}

test("the accessibility deep link uses the existing dialog without adding Home navigation", async ({ page }) => {
  await page.goto("./#accessibility");
  const dialog = page.getByRole("dialog", { name: en.accessibilityDocument, exact: true });
  await expect(dialog.getByRole("heading", { level: 2 })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page).not.toHaveURL(/#accessibility$/);
  await expect(page.getByRole("button", { name: en.howToUse, exact: true })).toBeFocused();
});

test.describe("offline documents", () => {
  test.use({ serviceWorkers: "allow" });
  test("all three approved documents open without a connection after the precache is ready", async ({ page, context }) => {
    test.skip(!production, "The precache requires the Production build.");
    await page.goto("./");
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await page.getByRole("button", { name: en.analyticsOwnPolicy, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator('[data-document-id="privacy"]')).toBeVisible();
    await dialog.getByRole("button", { name: en.backToConsent }).click();
    await expect(page.getByRole("button", { name: en.analyticsOwnPolicy, exact: true })).toBeFocused();
    expect(await page.evaluate(key => localStorage.getItem(key), ANALYTICS_CONSENT_KEY)).toBeNull();
    await page.getByRole("button", { name: en.howToUse, exact: true }).press("Enter");
    for (const id of ["privacy", "terms", "accessibility"] as const) {
      await dialog.locator(`[data-document="${id}"]`).click();
      await expect(dialog.locator(`[data-document-id="${id}"]`)).toBeVisible();
      await dialog.getByRole("button", { name: en.backToHelp }).click();
    }
    expect(await page.evaluate(key => localStorage.getItem(key), ANALYTICS_CONSENT_KEY)).toBeNull();
  });
});

test("production consent X stays off and withdrawal discards commands while the mocked tag loads", async ({ page, context }) => {
  test.skip(!production, "Only production requests Google.");
  let release = () => {};
  const delayed = new Promise<void>(resolve => { release = resolve; });
  const requests: string[] = [];
  await context.route("https://www.googletagmanager.com/**", async route => {
    await delayed;
    await route.fulfill({ contentType: "text/javascript", body: "" }).catch(() => {});
  });
  await context.route("https://*.google-analytics.com/**", route => route.abort());
  page.on("request", request => { if (/googletagmanager|google-analytics/.test(request.url())) requests.push(request.url()); });
  try {
    await page.goto("./");
    await expect(page.locator(".analytics-policy-link")).toHaveCount(1);
    await expect(page.getByText(enContent.ui.consentKids, { exact: true })).toBeVisible();
    await page.locator(".analytics-close").click();
    expect(await page.evaluate(key => localStorage.getItem(key), ANALYTICS_CONSENT_KEY)).toBe("denied");
    expect(requests).toHaveLength(0);
    await page.locator(".analytics-preferences").click();
    await page.locator(".analytics-primary").click();
    await expect.poll(() => requests.length).toBe(1);
    await page.locator(".analytics-preferences").click();
    await page.locator(".analytics-secondary").click();
    await expect(page.locator("#breath-flow-ga4")).toHaveCount(0);
    expect(await page.evaluate(() => window.dataLayer?.length)).toBe(0);
    expect(await page.evaluate(id => (window as unknown as Record<string, unknown>)[`ga-disable-${id}`], GA_MEASUREMENT_ID)).toBe(true);
  } finally {
    release();
  }
});
