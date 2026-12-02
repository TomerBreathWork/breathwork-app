import { test, expect, type Page } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import he from "../src/locales/he.json" with { type: "json" };
import ja from "../src/locales/ja.json" with { type: "json" };
import { observeSamples } from "./sample-observer";

const languages = { en, he, ja };
const detail = '[data-practice-detail="magic-balloon"]';
const card = '[data-practice="magic-balloon"]';
const voiceKey = "breath-flow-magic-balloon-introduction";

async function browse(page: Page, language: keyof typeof languages = "en", firstVisit = false, sound = "bowls") {
  await page.addInitScript(({ language, firstVisit, sound, voiceKey }) => {
    localStorage.setItem("breath-flow-language", language);
    if (!localStorage.getItem("still-settings"))
      localStorage.setItem("still-settings", JSON.stringify({ sound, volume: 1, audioOutputVersion: 1 }));
    if (!firstVisit && !localStorage.getItem(voiceKey))
      localStorage.setItem(voiceKey, JSON.stringify({ version: 1, he: { enabled: false } }));
  }, { language, firstVisit, sound, voiceKey });
  await page.goto("./");
  await page.locator(".explore-choice").click();
  await page.getByRole("button", { name: languages[language].categoryKids, exact: true }).click();
}

const audioStarts = (page: Page) => page.evaluate(() => (window as any).sampleAudio.starts as {
  url: string; at: number; playDuration?: number; offset: number; stops: number[];
}[]);

function trackNarration() {
  const Native = window.Audio;
  window.Audio = new Proxy(Native, {
    construct(target, args) {
      const audio = Reflect.construct(target, args);
      if (String(args[0]).includes("miya") && String(args[0]).includes("baloon")) {
        ((window as any).balloonNarrations ??= []).push(audio);
      }
      return audio;
    },
  });
}

const activeNarration = (page: Page) => page.evaluate(() =>
  ((window as any).balloonNarrations as HTMLAudioElement[] | undefined)?.find(audio => !audio.paused)?.currentTime ?? -1,
);

for (const [language, t] of Object.entries(languages) as [keyof typeof languages, typeof en][]) {
  for (const viewport of [{width:320,height:568},{width:568,height:320},{width:1280,height:900}]) {
    test(`${language} ${viewport.width}: Kids entry, exact copy, accessible settings and layout`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await browse(page, language);
      await expect(page.locator(".practice-card")).toHaveCount(3);
      await expect(page.locator(card)).toContainText(t.magicBalloonTitle);
      await expect(page.locator(card)).toContainText(t.magicBalloonShort);
      await page.locator(card).click();
      await expect(page.locator("html")).toHaveAttribute("dir", language === "he" ? "rtl" : "ltr");
      await expect(page.locator(detail + " h2")).toHaveText(t.magicBalloonTitle);
      await expect(page.locator(detail + " h3")).toHaveText(t.magicBalloonChildrenTitle);
      await expect(page.locator(detail + " .magic-balloon-child p")).toHaveText(t.magicBalloonChildrenBody);
      const parents = page.locator(detail + " .kids-parent-information");
      const settings = page.locator(detail + " .kids-practice-settings");
      const back = page.getByRole("button", { name: t.goBack, exact: true });
      const start = page.locator(".start-button");
      const scroll = page.getByRole("region", { name: t.magicBalloonTitle });
      await expect(back).toBeInViewport({ ratio: 1 });
      // A Japanese CompactLabel could leave the button on screen with 0px-wide text.
      expect(await back.evaluate(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getBoundingClientRect().width;
      })).toBeGreaterThan(10);
      await expect(parents).toHaveJSProperty("open", false);
      await expect(settings).toHaveJSProperty("open", false);
      await parents.locator("summary").click();
      await expect(page.locator(detail + " .kids-parent-information p")).toHaveText([
        t.magicBalloonParentsBody, t.magicBalloonParentsSettings, t.magicBalloonComfort,
      ]);
      await expect(page.locator(detail + " .kids-parent-information strong")).toHaveText(t.magicBalloonComfort);
      await expect(page.getByText(t.kidsVoice, { exact: true })).toHaveCount(language === "he" ? 1 : 0);
      await settings.locator("summary").click();
      await expect(parents).toHaveJSProperty("open", true);
      await expect(settings).toHaveJSProperty("open", true);
      const inhale = page.getByRole("slider", { name: t.kidsRhythm, exact: false });
      const exhale = page.getByRole("slider", { name: t.magicBalloonExhaleTime, exact: false });
      await expect(inhale).toHaveValue("3");
      await expect(exhale).toHaveValue("5");
      await expect(inhale).toHaveAttribute("min", "2");
      await expect(inhale).toHaveAttribute("max", "6");
      await expect(exhale).toHaveAttribute("min", "3");
      await expect(exhale).toHaveAttribute("max", "12");
      await expect(page.getByRole("slider")).toHaveCount(2);
      await expect(page.locator("#duration")).toHaveValue("1");
      await scroll.focus();
      await page.keyboard.press("End");
      await expect.poll(() => scroll.evaluate(node => Math.abs(node.scrollHeight - node.clientHeight - node.scrollTop))).toBeLessThan(1);
      const [body, footer, last] = await Promise.all([
        scroll.boundingBox(), start.boundingBox(), page.locator(detail + " .session-length").boundingBox(),
      ]);
      expect(last!.y).toBeGreaterThanOrEqual(body!.y);
      expect(body!.y + body!.height - last!.y - last!.height).toBeGreaterThanOrEqual(15);
      expect(footer!.y).toBeGreaterThanOrEqual(body!.y + body!.height);
      await expect(start).toBeInViewport({ ratio: 1 });
      await expect(back).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Home");
      await expect.poll(() => scroll.evaluate(node => node.scrollTop)).toBe(0);
      await expect(page.locator(detail + " .magic-balloon-child h3")).toBeInViewport({ ratio: 1 });
      await expect(page.locator(detail + " .magic-balloon-still")).toBeInViewport();
      expect(await page.locator(".app-page").evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
      expect(await page.locator(detail).evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
      await parents.locator("summary").click();
      await expect(parents).toHaveJSProperty("open", false);
      await back.click();
      await expect(page.locator(card)).toBeVisible();
    });
  }
}

test("320 × 568 with enlarged Japanese text keeps Back and Start visible while the body scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await browse(page, "ja");
  await page.locator(card).click();
  await page.evaluate(() => document.documentElement.style.fontSize = "32px");
  const region = page.getByRole("region", { name: ja.magicBalloonTitle });
  await page.locator(detail + " .kids-parent-information summary").click();
  await page.locator(detail + " .kids-practice-settings summary").click();
  await region.focus();
  await page.keyboard.press("End");
  await expect(page.locator("#duration")).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".start-button")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: ja.goBack, exact: true })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Home");
  await expect.poll(() => region.evaluate(node => node.scrollTop)).toBe(0);
  await expect(page.locator(detail + " .magic-balloon-child h3")).toBeInViewport();
});

test("edited settings survive Back, fresh reload and reentry without changing other profiles", async ({ page }) => {
  await browse(page);
  const profiles = () => page.evaluate(() => ["still-settings", "breath-flow-kids-settings", "breath-flow-bee-settings"]
    .map(key => localStorage.getItem(key)));
  const before = await profiles();
  await page.locator(card).click();
  const sliders = async () => {
    await page.locator(".kids-practice-settings summary").click();
    return [page.locator("#magic-balloon-phase-0"), page.locator("#magic-balloon-phase-2")];
  };
  const [inhale, exhale] = await sliders();
  await inhale.press("End");
  await exhale.press("Home");
  await page.locator("#duration").fill("7");
  await expect(inhale).toHaveValue("6");
  await expect(exhale).toHaveValue("3");
  await page.goBack();
  await page.goForward();
  await sliders();
  await expect(inhale).toHaveValue("6");
  await expect(exhale).toHaveValue("3");
  await expect(page.locator("#duration")).toHaveValue("7");
  await page.reload();
  await page.locator(".explore-choice").click();
  await page.locator(card).click();
  await sliders();
  await expect(inhale).toHaveValue("6");
  await expect(exhale).toHaveValue("3");
  await expect(page.locator("#duration")).toHaveValue("7");
  expect(await profiles()).toEqual(before);
});

test("default clock drives stationary transitions, three inflations, release, pause, restart and completion", async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.install();
  await browse(page, "en", false, "silent");
  await page.locator(card).click();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 60_000));
  await page.locator(".start-button").click();
  const circle = page.locator(".magic-balloon-circle .breath-circle");
  const remaining = page.locator(".remaining-value");
  const pose = () => circle.locator("[data-balloon-size]").evaluate(node => Number(node.getAttribute("data-balloon-size")));
  const water = () => circle.locator(".water").evaluate(node => parseFloat((node as HTMLElement).style.height));
  await expect(remaining).toHaveText("01:03");
  let time = 0;
  async function go(elapsed: number) {
    const advance = elapsed + 3000 - time;
    await page.clock.fastForward(advance);
    time += advance;
  }
  await go(1500);
  await expect(circle).toHaveAttribute("data-phase", "0");
  expect(await water()).toBeCloseTo(50, 0);
  for (const [lap, start, end] of [[0,.27,.49],[1,.49,.73],[2,.73,1]]) {
    await go(lap*9000+3040);
    await expect(circle).toHaveAttribute("data-phase", "transition");
    await expect(circle.locator(".phase-count,.ring-progress")).toHaveCount(0);
    await expect(circle.locator("h2")).toBeEmpty();
    await expect(page.locator(".phase-guidance")).toBeEmpty();
    expect(await water()).toBe(100);
    expect(await pose()).toBe(start);
    await go(lap*9000+3450);
    expect(await pose()).toBe(start);
    await go(lap*9000+6000);
    await expect(circle).toHaveAttribute("data-phase","2");
    expect(await water()).toBeCloseTo(50,0);
    expect(await pose()).toBeCloseTo((start+end)/2,2);
    await go(lap*9000+8550);
    await expect(circle).toHaveAttribute("data-phase","transition");
    expect(await water()).toBe(0);
    expect(await pose()).toBe(end);
  }
  await go(28500);
  expect(await pose()).toBeCloseTo(.635, 2);
  await page.getByRole("button",{name:en.pause,exact:true}).click();
  const frozen = [await pose(),await water()];
  await page.clock.runFor(2000);
  expect([await pose(),await water()]).toEqual(frozen);
  await page.getByRole("button",{name:en.resume,exact:true}).click();
  await expect(circle).toHaveAttribute("data-status","running");
  await page.clock.fastForward(600);
  expect(await pose()).toBeLessThan(frozen[0]);
  expect(await pose()).toBeGreaterThan(.27);
  await page.getByRole("button",{name:en.restart,exact:true}).click();
  await expect(circle).toHaveAttribute("data-phase","preparation");
  await expect(remaining).toHaveText("01:03");
  await page.clock.fastForward(31_500);
  expect(await pose()).toBeCloseTo(.635, 2);
  await page.getByRole("button",{name:en.stop,exact:true}).click();
  await expect(page.locator(detail)).toBeVisible();
  await page.locator(".start-button").click();
  await expect(circle).toHaveAttribute("data-phase","preparation");
  await page.clock.fastForward(3100);
  await page.clock.fastForward(62_850);
  await expect(circle).toHaveCount(1);
  await page.clock.runFor(100);
  await expect(page.locator(detail)).toBeVisible();
});

for (const inhale of [2, 6]) {
  test(`release cap: a ${inhale}-second inhale releases within the active phase`, async ({ page }) => {
    await page.clock.install();
    await browse(page, "en", false, "silent");
    await page.locator(card).click();
    await page.locator(".kids-practice-settings summary").click();
    await page.locator("#magic-balloon-phase-0").press(inhale === 2 ? "Home" : "End");
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 60_000));
    await page.locator(".start-button").click();
    const releaseDuration = Math.min(3, inhale) * 1000;
    const releaseStart = 3000 + 3 * (inhale + 6) * 1000;
    const circle = page.locator(".magic-balloon-circle .breath-circle");
    const size = () => circle.locator("[data-balloon-size]").evaluate(node => Number(node.getAttribute("data-balloon-size")));
    await page.clock.fastForward(releaseStart + releaseDuration / 2);
    await expect(circle).toHaveAttribute("data-phase", "0");
    expect(await size()).toBeCloseTo(.635, 2);
    await page.clock.fastForward(releaseDuration / 2 - 100);
    expect(await size()).toBeGreaterThan(.27);
    await page.clock.fastForward(150);
    await expect(circle).toHaveAttribute("data-phase", inhale === 2 ? "transition" : "0");
    expect(await size()).toBe(.27);
    await page.clock.fastForward(inhale * 1000 - releaseDuration + 200);
    await expect(circle).toHaveAttribute("data-phase", "transition");
    expect(await size()).toBe(.27);
    await page.clock.fastForward(300);
    await expect(circle).toHaveAttribute("data-phase", "2");
  });
}

test("first-visit Hebrew narration pauses, resumes, skips, replays and cancels before any practice audio", async ({ page }) => {
  await page.addInitScript(trackNarration);
  await page.addInitScript(observeSamples);
  await browse(page, "he", true);
  await page.locator(card).click();
  const intro = page.locator(detail);
  await expect(intro).toHaveAttribute("data-narrating", "true");
  await expect.poll(() => activeNarration(page)).toBeGreaterThan(.1);
  await page.getByRole("button", { name: he.pause, exact: true }).click();
  await expect(intro).toHaveAttribute("data-narration-paused", "true");
  expect(await activeNarration(page)).toBe(-1);
  await page.getByRole("button", { name: he.resume, exact: true }).click();
  await expect.poll(() => activeNarration(page)).toBeGreaterThan(.1);
  await page.getByRole("button", { name: he.kidsSkipIntroduction, exact: true }).click();
  await expect(page.locator(".session-panel")).toHaveCount(0);
  expect(await activeNarration(page)).toBe(-1);
  expect(await audioStarts(page)).toHaveLength(0);
  await page.getByRole("button", { name: he.kidsReplayIntroduction, exact: true }).click();
  await expect.poll(() => activeNarration(page)).toBeGreaterThan(.1);
  await page.goBack();
  await expect(page.locator(card)).toBeVisible();
  expect(await activeNarration(page)).toBe(-1);
  await page.locator(card).click();
  await expect(intro).toHaveAttribute("data-narrating", "false");
  await page.getByRole("checkbox", { name: he.kidsVoice }).uncheck();
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null").he, voiceKey);
  expect(stored).toEqual({enabled:false,acknowledged:true});
  expect(await page.evaluate(() => localStorage.getItem("breath-flow-bee-introduction"))).toBe(null);
  await page.getByRole("button",{name:he.start,exact:true}).click();
  await expect(page.locator(".breath-circle")).toHaveAttribute("data-phase","preparation");
  expect(await activeNarration(page)).toBe(-1);
  expect(await audioStarts(page)).toHaveLength(0);
  await expect.poll(async () => (await audioStarts(page)).length).toBe(1);
  await page.reload();
  await page.locator(".explore-choice").click();
  await page.locator(card).click();
  await expect(page.getByRole("checkbox", { name: he.kidsVoice })).not.toBeChecked();
  await expect(intro).toHaveAttribute("data-narrating", "false");
});

test("real cues end at the active phase boundary, mute and unmute change future playback, and stop cancels", async ({ page }) => {
  await page.addInitScript(observeSamples);
  await browse(page);
  await page.locator(card).click();
  await page.locator(".start-button").click();
  await expect.poll(async () => (await audioStarts(page)).length).toBe(1);
  const [nose] = await audioStarts(page);
  expect(decodeURIComponent(nose.url)).toContain("nose inhale master");
  expect(nose.playDuration).toBeGreaterThan(2.9);
  expect(nose.playDuration).toBeLessThanOrEqual(3);
  await page.locator(".practice-mute").click();
  await expect(page.locator(".practice-mute")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".breath-circle")).toHaveAttribute("data-phase", "2");
  expect(await audioStarts(page)).toHaveLength(1);
  await page.locator(".practice-mute").click();
  await expect.poll(async () => (await audioStarts(page)).length, {timeout:7000}).toBe(2);
  const resumed = (await audioStarts(page))[1];
  expect(decodeURIComponent(resumed.url)).toContain("nose inhale master");
  await page.getByRole("button",{name:en.stop,exact:true}).click();
  await expect(page.locator(detail)).toBeVisible();
  expect((await audioStarts(page))[1].stops.length).toBe(1);
});

test("a live default cycle schedules release-only on the fourth inhale", async ({ page }) => {
  test.setTimeout(50_000);
  await page.addInitScript(observeSamples);
  await browse(page);
  await page.locator(card).click();
  await page.locator(".start-button").click();
  await expect.poll(async () => (await audioStarts(page)).length, { timeout: 38_000 }).toBe(8);
  const cues = await audioStarts(page);
  const names = ["nose inhale", "baloon long", "nose inhale", "baloon long",
    "nose inhale", "baloon long", "baloon empty", "baloon long"];
  const times = [0, 3.5, 9, 12.5, 18, 21.5, 27, 30.5];
  for (const [i, cue] of cues.entries()) {
    expect(decodeURIComponent(cue.url)).toContain(names[i]);
    expect(Math.abs(cue.at - cues[0].at - times[i])).toBeLessThan(.15);
    expect(cue.offset).toBe(0);
    if (i < cues.length - 1) expect(cue.at + cue.playDuration!).toBeLessThanOrEqual(cues[i + 1].at - .45);
  }
  expect(cues[6].playDuration).toBeCloseTo(1.64, 1);
});

test.describe("production offline", () => {
  test.use({ serviceWorkers: "allow" });
  test.skip(process.env.PLAYWRIGHT_TEST_PRODUCTION !== "1", "Real service worker requires a production build.");

  test("precache supplies all three artwork layers, narration, and the selected breathing sounds offline", async ({ page, context }) => {
    await page.addInitScript(trackNarration);
    await page.addInitScript(observeSamples);
    await browse(page, "he", true);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);

    const cached = await page.evaluate(async () => {
      const names = (await Promise.all((await caches.keys()).map(async name => (await caches.open(name)).keys())))
        .flat().map(request => decodeURIComponent(request.url).split("/").at(-1));
      return names.filter(name => /(?:watercolor-sky|fixed-boy-and-opening|balloon-coral|nose inhale master|baloon (?:long|empty)|miya baloon Mastered)/.test(name ?? ""));
    });
    expect(cached).toHaveLength(7);

    await context.setOffline(true);
    await page.reload();
    await page.locator(".explore-choice").click();
    await page.getByRole("button", { name: he.categoryKids, exact: true }).click();
    await page.locator(card).click();
    await expect.poll(() => activeNarration(page)).toBeGreaterThan(.15);
    await page.locator(detail + " .magic-balloon-sky").evaluate((image: HTMLImageElement) => image.decode());
    await page.locator(detail + " .magic-balloon-layers image").evaluateAll(async images => {
      for (const image of images) {
        const decoded = new Image();
        decoded.src = (image as SVGImageElement).href.baseVal;
        await decoded.decode();
        if (decoded.naturalWidth !== 1254) throw new Error("Missing original layer");
      }
    });
    await page.getByRole("button", { name: he.kidsSkipIntroduction, exact: true }).click();
    await page.getByRole("button", { name: he.start, exact: true }).click();
    await expect.poll(async () => (await audioStarts(page)).length).toBe(1);
    const first = (await audioStarts(page))[0];
    expect(decodeURIComponent(first.url)).toContain("nose inhale master");
    const decoded = await page.evaluate(() => (window as any).sampleAudio.decoded.map((entry: { url: string }) => decodeURIComponent(entry.url)));
    for (const name of ["nose inhale master", "baloon long", "baloon empty"]) {
      expect(decoded.some((url: string) => url.includes(name))).toBe(true);
    }
  });
});
