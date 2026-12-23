import { expect, test, type Page } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };

const kidsURL = /\/breathwork-app\/kids\.html$/;
const adultURL = /\/breathwork-app\/$/;
const collector = "https://www.google-analytics.com/g/collect";
const tag = "https://www.googletagmanager.com/**";
const seal = (page: Page) => page.evaluate(() => ({
  area: document.documentElement.dataset.breathFlow,
  referrer: document.referrer,
  tag: !!document.querySelector("#breath-flow-ga4"),
  bridge: typeof window.gtag,
  queue: typeof window.dataLayer,
}));

test("an already-loaded tag is stopped before crossing, and adult hits cannot identify Kids after native history navigation", async ({ page, context }) => {
  test.skip(process.env.PLAYWRIGHT_TEST_PRODUCTION !== "1", "The real app only inserts a tag in Production.");
  const hits: { name: string; path: string; referrer: string; params: unknown }[] = [];
  const documents: { url: string; referrer: string }[] = [];
  let tagLoads = 0;
  await context.route(tag, route => {
    tagLoads += 1;
    return route.fulfill({ contentType: "text/javascript", body: `
      const id = new URL(document.currentScript.src).searchParams.get("id");
      const send = (name, params) => {
        if (window["ga-disable-" + id] !== false) return;
        navigator.sendBeacon(${JSON.stringify(collector)}, JSON.stringify({
          name, params, path: location.pathname + location.search + location.hash, referrer: document.referrer
        }));
      };
      const dispatch = entry => { if (entry[0] === "event") send(entry[1], entry[2]); };
      window.dataLayer.forEach(dispatch);
      const push = window.dataLayer.push.bind(window.dataLayer);
      window.dataLayer.push = (...entries) => { entries.forEach(dispatch); return push(...entries); };
      document.addEventListener("visibilitychange", () => send("mock_visibility"));
      window.addEventListener("pagehide", () => send("mock_pagehide"));
      window.addEventListener("popstate", () => send("mock_history"));
      window.mockTagReady = true;
    ` });
  });
  await context.route("https://*.google-analytics.com/**", route => {
    hits.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await context.route("**/breathwork-app/**", async route => {
    if (route.request().isNavigationRequest()) {
      documents.push({ url: route.request().url(), referrer: (await route.request().allHeaders()).referer ?? "" });
    }
    await route.continue();
  });
  await page.goto("./");
  await page.locator(".analytics-preferences").click();
  await page.locator(".analytics-primary").click();
  await page.waitForFunction(() => "mockTagReady" in window);
  await expect.poll(() => hits.some(hit => hit.name === "app_opened")).toBe(true);
  await page.locator(".explore-choice").click();

  await page.locator('[data-practice="magic-balloon"]').click();
  await expect(page).toHaveURL(kidsURL);
  await expect(page.locator('[data-practice-detail="magic-balloon"]')).toBeVisible();
  expect(await seal(page)).toEqual({ area: "kids", referrer: "", tag: false, bridge: "undefined", queue: "undefined" });
  expect(tagLoads).toBe(1);
  expect(context.pages()).toHaveLength(1);

  await page.clock.install();
  await page.locator(".start-button").click();
  await page.clock.runFor(3600);
  await page.getByRole("button", { name: en.stop, exact: true }).click();
  await expect(page.locator('[data-practice-detail="magic-balloon"]')).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-practice-detail="magic-balloon"]')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(adultURL);
  await expect(page.locator(".practice-list")).toBeVisible();
  await page.waitForFunction(() => "mockTagReady" in window);
  expect(await page.evaluate(() => localStorage.getItem("breath-flow-analytics-consent"))).toBe("granted");
  expect((await seal(page)).referrer).toBe("");
  await page.goForward();
  await expect(page).toHaveURL(kidsURL);
  await expect(page.locator('[data-practice-detail="magic-balloon"]')).toBeVisible();
  expect((await seal(page)).tag).toBe(false);
  await page.goBack();
  await expect(page).toHaveURL(adultURL);
  await page.locator('[data-practice="box"]').click();
  await expect.poll(() => hits.some(hit => hit.name === "practice_selected")).toBe(true);
  await page.locator(".discovery-back").click();
  await page.getByRole("button", { name: en.categoryKids, exact: true }).click();
  await expect(page).toHaveURL(kidsURL);
  expect((await seal(page)).bridge).toBe("undefined");
  await page.getByRole("button", { name: en.allPractices, exact: true }).click();
  await expect(page).toHaveURL(adultURL);
  await expect(page.locator(".practice-list")).toBeVisible();
  await page.waitForFunction(() => "mockTagReady" in window);
  expect(JSON.stringify(hits)).not.toMatch(/kids|magic-balloon|flower-candle|bee-breathing|mock_pagehide/);
  expect(documents.filter(doc => new URL(doc.url).pathname.endsWith("kids.html")).length).toBeGreaterThan(0);
  expect(documents.every(doc => doc.referrer === "")).toBe(true);
});

test("a direct Kids link gates first use and browser policy rejects external fetch, beacon, script, image and frame", async ({ page, context }) => {
  let attempts = 0;
  await context.route("https://**/*", route => { attempts += 1; return route.abort(); });
  await page.addInitScript(() => {
    localStorage.setItem("breath-flow-analytics-consent", "granted");
    localStorage.removeItem("breath-flow-kids-welcome-v1");
  });
  await page.goto("./kids.html#bee-breathing");
  const welcome = page.getByRole("dialog", { name: en.kidsWelcomeTitle });
  await expect(welcome).toBeVisible();
  await expect(page.locator(".kids-details")).toHaveCount(0);
  await welcome.getByRole("button", { name: en.kidsWelcomeAccept }).click();
  await expect(page.locator(".bee-details")).toBeVisible();
  await expect(page).toHaveURL(kidsURL);
  expect(await seal(page)).toEqual({ area: "kids", referrer: "", tag: false, bridge: "undefined", queue: "undefined" });
  const blocked = await page.evaluate(async endpoint => {
    const violations = new Set<string>();
    const add = (event: SecurityPolicyViolationEvent) => {
      if (event.blockedURI.startsWith("https://www.google-analytics.com")) violations.add(event.effectiveDirective);
    };
    document.addEventListener("securitypolicyviolation", add);
    const failedFetch = await fetch(endpoint + "?fetch").then(() => false, () => true);
    navigator.sendBeacon(endpoint + "?beacon", "test");
    const script = Object.assign(document.createElement("script"), { src: endpoint + "?script" });
    const img = Object.assign(document.createElement("img"), { src: endpoint + "?image" });
    const frame = Object.assign(document.createElement("iframe"), { src: endpoint + "?frame" });
    document.body.append(script, img, frame);
    const end = Date.now() + 3000;
    while (violations.size < 4 && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 20));
    document.removeEventListener("securitypolicyviolation", add);
    script.remove(); img.remove(); frame.remove();
    return { failedFetch, violations: [...violations] };
  }, collector);
  expect(blocked.failedFetch).toBe(true);
  expect(blocked.violations).toEqual(expect.arrayContaining(["connect-src", "script-src-elem", "img-src", "frame-src"]));
  expect(attempts).toBe(0);
  await page.locator(".discovery-back").click();
  await expect(page.getByRole("button", { name: en.categoryKids })).toHaveAttribute("aria-pressed", "true");
  await page.goto("./#details/magic-balloon");
  await expect(page).toHaveURL(kidsURL);
  await expect(welcome).toBeVisible();
  expect((await seal(page)).tag).toBe(false);
  expect(attempts).toBe(0);
});

test.describe("offline Kids document", () => {
  test.use({ serviceWorkers: "allow" });
  test("the existing manifest and service worker support the protected Kids document in standalone offline use", async ({ page, context }) => {
    test.skip(process.env.PLAYWRIGHT_TEST_PRODUCTION !== "1", "Offline mode uses a Production build.");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
    await page.goto("./");
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const manifest = await page.evaluate(async () => (await fetch(document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href)).json());
    expect(manifest).toMatchObject({ scope: "/breathwork-app/", display: "standalone" });
    await page.evaluate(() => localStorage.removeItem("breath-flow-kids-welcome-v1"));
    await context.setOffline(true);
    await page.locator(".explore-choice").click();
    await page.getByRole("button", { name: en.categoryKids, exact: true }).click();
    await expect(page).toHaveURL(kidsURL);
    await page.getByRole("dialog", { name: en.kidsWelcomeTitle }).getByRole("button", { name: en.kidsWelcomeAccept }).click();
    await page.locator('[data-practice="bee-breathing"]').click();
    await page.reload();
    await expect(page.locator(".bee-details")).toBeVisible();
    expect((await seal(page)).tag).toBe(false);
    await page.locator(".discovery-back").click();
    await page.locator(".discovery-back").click();
    await expect(page).toHaveURL(adultURL);
    await expect(page.locator(".home-welcome")).toBeVisible();
  });
});
