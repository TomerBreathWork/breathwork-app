import { observeSamples } from "./sample-observer";
import { showRetainedAdvanced } from "./retained-advanced";
import { configureBreathing } from "./configure-breathing";
import { test as base, expect, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve, sep } from "node:path";
import en from "../src/locales/en.json" with { type: "json" };
import ja from "../src/locales/ja.json" with { type: "json" };
import { firstPracticeKey, firstPracticeValue } from "../src/first-practice-acknowledgement";

// Serve two real production precaches without rebuilding/dist mutation during
// concurrent tests. The two document revisions change together on deployment.
type Site = {
  url: string;
  release: (version: 1 | 2) => void;
  fail: (file: string | undefined) => void;
  requests: string[];
};
const test = base.extend<{ site: Site }>({
  site: async ({}, use) => {
    const root = resolve("dist");
    const script = readFileSync(join(root, "service-worker.js"), "utf8");
    const digest = (text: string) =>
      createHash("md5").update(text).digest("hex");
    const updatedDocuments = new Map<string, string>();
    let updatedScript = script + "\n// release two\n";
    for (const file of ["index.html", "kids.html"]) {
      const original = readFileSync(join(root, file), "utf8");
      const updated = original.replace("</head>", '<meta name="test-release" content="two" /></head>');
      expect(script).toContain(digest(original));
      updatedScript = updatedScript.replaceAll(digest(original), digest(updated));
      updatedDocuments.set(file, updated);
    }
    let version = 1,
      failedFile: string | undefined;
    const requests: string[] = [];
    const mime: Record<string, string> = {
      html: "text/html",
      js: "text/javascript",
      css: "text/css",
      svg: "image/svg+xml",
      png: "image/png",
      ico: "image/x-icon",
      webp: "image/webp",
      MP3: "audio/mpeg",
      json: "application/json",
      webmanifest: "application/manifest+json",
    };
    const server = createServer((request, response) => {
      const url = new URL(request.url!, "http://localhost");
      requests.push(url.pathname);
      if (!url.pathname.startsWith("/breathwork-app/")) {
        response.writeHead(404).end();
        return;
      }
      const file =
        decodeURIComponent(url.pathname.slice("/breathwork-app/".length)) ||
        "index.html";
      const path = resolve(root, file);
      if (!path.startsWith(root + sep) || file === failedFile) {
        response.writeHead(404).end();
        return;
      }
      try {
        const bytes =
          version === 2
            ? (file === "service-worker.js" ? updatedScript : updatedDocuments.get(file) ?? readFileSync(path))
            : readFileSync(path);
        response.writeHead(200, {
          "Content-Type":
            mime[file.split(".").at(-1)!] || "application/octet-stream",
          "Cache-Control": "no-store",
        });
        response.end(bytes);
      } catch {
        response.writeHead(404).end();
      }
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const address = server.address() as { port: number };
    await use({
      url: `http://127.0.0.1:${address.port}/breathwork-app/`,
      requests,
      release: (next) => {
        version = next;
      },
      fail: (file) => {
        failedFile = file;
      },
    });
    await new Promise<void>((done, reject) =>
      server.close((error) => (error ? reject(error) : done())),
    );
  },
});
test.use({ serviceWorkers: "allow", viewport: { width: 375, height: 812 } });
test.beforeEach(async ({ context }) => {
  // These fixtures serve on random origins outside the default storage state.
  await context.addInitScript(({ key, value }) => {
    localStorage.setItem("breath-flow-kids-welcome-v1", "1");
    localStorage.setItem(key, value);
  }, { key: firstPracticeKey, value: firstPracticeValue });
});
test.skip(
  process.env.PLAYWRIGHT_TEST_PRODUCTION !== "1",
  "PWA requires the production build.",
);

async function open(page: Page, url: string, sound = "silent") {
  await page.addInitScript(
    ({ sound }) => {
      if (!localStorage.getItem("breath-flow-analytics-consent"))
        localStorage.setItem("breath-flow-analytics-consent", "denied");
      if (!localStorage.getItem("still-settings"))
        localStorage.setItem(
          "still-settings",
          JSON.stringify({
            sound,
            preset: "coherentBreathing",
            rhythm: [5.5, 0, 5.5, 0],
            minutes: 1,
            audioOutputVersion: 1, volume: 0.25,
            background: "photo-3",
          }),
        );
    },
    { sound },
  );
  await page.goto(url);
  await page.locator('[data-home-choice="coherent"]').click();
  await configureBreathing(page, { minutes: 1 });
}
async function ready(page: Page) {
  await showRetainedAdvanced(page); await page.getByRole("button", { name: en.advanced, exact: true }).click();
  await expect(page.locator(".app-view > [data-offline-status]")).toHaveAttribute(
    "data-offline-status",
    "offlineReady",
    { timeout: 15000 },
  );
  await showRetainedAdvanced(page); await page.getByRole("button", { name: en.advanced, exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
}
async function checkForUpdate(page: Page) {
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())!.update();
  });
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          (await navigator.serviceWorker.getRegistration())?.waiting?.state,
      ),
    )
    .toBe("installed");
}

test("approved assets, initial HTML social metadata, icons and standalone manifest", async ({
  page,
  request,
  site,
}) => {
  const response = await request.get(site.url);
  const html = await response.text();
  expect(html).toContain(
    "<title>Breath Flow — Breathe. Be Present. Feel Better.</title>",
  );
  expect(html).toContain('name="twitter:card" content="summary_large_image"');
  for (const property of ["og:image", "og:url"])
    expect(html).toMatch(
      new RegExp(
        `property="${property}" content="https://tomerbreathwork.github.io/breathwork-app/`,
      ),
    );
  expect(html).toContain('content="1200"');
  expect(html).toContain('content="630"');
  const manifest = await (
    await request.get(site.url + "brand/app.webmanifest")
  ).json();
  expect(manifest).toMatchObject({
    name: "Breath Flow",
    short_name: "Breath Flow",
    description: "Breathe. Be Present. Feel Better.",
    start_url: "/breathwork-app/",
    scope: "/breathwork-app/",
    display: "standalone",
    theme_color: "#19484A",
    background_color: "#F6F1E8",
  });
  expect(
    manifest.icons.map((icon: { purpose: string }) => icon.purpose),
  ).toEqual(["any", "any", "maskable"]);
  for (const icon of manifest.icons)
    expect((await request.get(site.url + "brand/" + icon.src)).ok()).toBe(true);
  await open(page, site.url);
  await ready(page);
  await expect(page).toHaveTitle(
    "Breath Flow — Breathe. Be Present. Feel Better.",
  );
  await expect(page.locator(".brand-mark")).toHaveAttribute(
    "src",
    "/breathwork-app/brand/header-logo.webp",
  );
  for (const selector of ['link[rel="icon"]', 'link[rel="apple-touch-icon"]']) {
    for (const href of await page
      .locator(selector)
      .evaluateAll((els) => els.map((el) => (el as HTMLLinkElement).href)))
      expect((await request.get(href)).ok()).toBe(true);
  }
  await expect(page.locator(".brand-mark")).toHaveJSProperty(
    "naturalHeight",
    256,
  );
});

test("offline reload retains settings, all photographs, decoded recordings and a full breathing cycle", async ({
  page,
  context,
  site,
}) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page, site.url, "recordings");
  await ready(page);
  await page.addInitScript(() => {
    (window as any).offlineVoices = 0;
    (window as any).offlineGains = [];
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      createGain() {
        const gain = super.createGain();
        (window as any).offlineGains.push(gain);
        return gain;
      }
      createBufferSource() {
        const source = super.createBufferSource(),
          start = source.start.bind(source);
        source.start = (...args) => {
          (window as any).offlineVoices++;
          start(...args);
        };
        return source;
      }
    };
  });
  // A returning offline user may still have the old hidden quiet master. The
  // cached new application must migrate that audio field without losing rhythm.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("still-settings")!);
    delete saved.audioOutputVersion;
    localStorage.setItem("still-settings", JSON.stringify(saved));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".settings-panel")).toHaveAttribute("data-home-state", "choosing");
  await page.locator('[data-home-choice="coherent"]').click();
  await expect(page.locator(".settings-panel")).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("still-settings")!).rhythm,
    ),
  ).toEqual([5.5, 0, 5.5, 0]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("still-settings")!).volume)).toBe(1);
  const assets = await page.evaluate(async () => {
    const paths = [1, 2, 3, 4, 5].map((i) => `media/backgrounds/${i}.webp`);
    const images = await Promise.all(
      paths.map(async (path) => {
        const image = new Image();
        image.src = new URL(path, location.href).href;
        await image.decode();
        return image.naturalWidth;
      }),
    );
    const audio = new AudioContext();
    const recordings = await Promise.all(
      ["inhale 4.MP3", "hold 4.MP3", "exhale 4.MP3", "bowls/low_F3_174Hz.mp3", "bowls/high_F4_349Hz.mp3", "bowls/mid_C4_262Hz.mp3", "bowls/warm_A3_218Hz.mp3"].map(async (file) => {
        const response = await fetch(
          new URL(`media/audio/${file.split("/").map(encodeURIComponent).join("/")}`, location.href),
        );
        return (await audio.decodeAudioData(await response.arrayBuffer()))
          .duration;
      }),
    );
    await audio.close();
    return { images, recordings };
  });
  assets.images.forEach((width) => expect(width).toBeGreaterThan(0));
  assets.recordings.forEach((duration) => expect(duration).toBeGreaterThan(0));
  // The approved installation guidance and new sections are available from the
  // cached locale bundle too, without fetching anything while the dialog opens.
  await page.getByRole("button", { name: en.howToUse, exact: true }).click();
  const help = page.getByRole("dialog");
  for (const title of [en.helpInstallTitle, en.helpFutureTitle, en.helpContactTitle])
    await expect(help.getByRole("heading", { name: title, exact: true })).toHaveCount(1);
  await expect(help.locator(".help-body > section:not(.help-documents)").last().locator("h3")).toHaveText(en.helpContactTitle);
  await page.keyboard.press("Escape");
  // The real recorded-audio mode unlocks, loads and plays offline.
  await page.getByRole("button", { name: en.start, exact: true }).click();
  await expect(page.locator(".breath-circle")).toHaveAttribute(
    "data-phase",
    "preparation",
  );
  await expect(page.locator(".remaining-value")).toHaveText("01:06");
  expect(await page.evaluate(() => (window as any).offlineVoices)).toBe(0);
  await expect(page.locator(".breath-circle")).toHaveAttribute(
    "data-phase",
    "0",
    { timeout: 7000 },
  );
  await expect
    .poll(() => page.evaluate(() => (window as any).offlineVoices))
    .toBeGreaterThan(0);
  const offlineGain = await page.evaluate(() => (window as any).offlineGains[0].gain.value * (window as any).offlineGains[2].gain.value);
  expect(offlineGain).toBeGreaterThan(1.3); expect(offlineGain).toBeLessThan(1.5);
  await page.getByRole("button", { name: en.pause, exact: true }).click();
  const paused = await page.locator(".remaining-value").innerText();
  await page.waitForTimeout(250);
  await expect(page.locator(".remaining-value")).toHaveText(paused);
  await page.getByRole("button", { name: en.resume, exact: true }).click();
  await expect(page.locator(".breath-circle")).toHaveAttribute(
    "data-status",
    "running",
  );
  await page.getByRole("button", { name: en.restart, exact: true }).click();
  await expect(page.locator(".breath-circle")).toHaveAttribute(
    "data-phase",
    "preparation",
  );
  await page.getByRole("button", { name: en.stop, exact: true }).click();
  // Default synthesis also renders entirely offline, plus locale switching.
  await showRetainedAdvanced(page); await page.getByRole("button", { name: en.advanced, exact: true }).click();
  await page
    .getByRole("combobox", { name: en.sound, exact: true })
    .selectOption("bowls");
  await showRetainedAdvanced(page); await page.getByRole("button", { name: en.advanced, exact: true }).click();
  await page
    .getByRole("combobox", { name: en.language, exact: true })
    .selectOption("ja");
  await expect(page.locator(".phase-row > label:first-child")).toHaveText([
    "吸う",
    "止める",
    "吐く",
    "止める",
  ]);
  await page.getByRole("button", { name: ja.start, exact: true }).click();
  await expect(page.locator(".breath-circle")).toHaveAttribute(
    "data-phase",
    "0",
    { timeout: 10000 },
  );
  await expect(page.locator(".breath-circle")).toHaveAttribute(
    "data-phase",
    "2",
    { timeout: 7000 },
  );
  await expect(page.locator(".breath-circle")).toHaveAttribute(
    "data-phase",
    "0",
    { timeout: 7000 },
  );
  await page.getByRole("button", { name: ja.stop, exact: true }).click();
  await page.locator('[data-home-choice="explore"]').click();
  await expect(page.locator(".practice-card")).toHaveCount(8);
  await page.locator('[data-practice="equal"]').click();
  await expect(page.locator(".details-body")).toContainText(
    ja.equalExplanation,
  );
  await page.locator("#practice-base").fill("5.5");
  await page.locator("#duration").fill("1");
  await page.getByRole("button", { name: ja.start, exact: true }).click();
  await expect(page.locator(".phase-count")).toHaveText("3");
  await expect(page.locator(".breath-circle")).toHaveAttribute(
    "data-phase",
    "0",
    { timeout: 7000 },
  );
  await page.getByRole("button", { name: ja.stop, exact: true }).click();
  await expect(page.locator("[data-practice-detail]")).toHaveAttribute(
    "data-practice-detail",
    "equal",
  );
  await page.reload();
  await expect(page.locator(".app-page")).toHaveAttribute("lang", "ja");
  expect(errors).toEqual([]);
});

test("failed essential download never claims offline readiness; retry recovers", async ({
  page,
  site,
}) => {
  site.fail("media/audio/hold 4.MP3");
  await open(page, site.url);
  await showRetainedAdvanced(page); await page.getByRole("button", { name: en.advanced, exact: true }).click();
  await expect(page.locator(".app-view > [data-offline-status]")).toHaveAttribute(
    "data-offline-status",
    "offlineUnavailable",
    { timeout: 15000 },
  );
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(
    false,
  );
  site.fail(undefined);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator(".app-view > [data-offline-status]")).toHaveAttribute(
    "data-offline-status",
    "offlineReady",
    { timeout: 15000 },
  );
});

test("update waits through preparation and pause, then reloads safely and removes old HTML revision", async ({
  page,
  site,
}) => {
  await open(page, site.url);
  await ready(page);
  await configureBreathing(page, {
    preset: "custom",
    rhythm: [6.5, 1.5, 8, 0.5],
    minutes: 7,
  });
  await page.getByRole("button", { name: en.start, exact: true }).click();
  site.release(2);
  await checkForUpdate(page);
  // Explicit attempts must also be refused while busy, not just deferred by UI.
  await page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistration())!.waiting!.postMessage({
      type: "BREATH_FLOW_ACTIVATE_IF_IDLE",
    }),
  );
  await page.waitForTimeout(200);
  await expect(page.locator('meta[name="test-release"]')).toHaveCount(0);
  await expect(page.locator(".session-panel")).toBeVisible();
  await page.getByRole("button", { name: en.pause, exact: true }).click();
  const count = await page.locator(".phase-count").innerText();
  await page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistration())!.waiting!.postMessage({
      type: "BREATH_FLOW_ACTIVATE_IF_IDLE",
    }),
  );
  await page.waitForTimeout(200);
  await expect(page.locator(".phase-count")).toHaveText(count);
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          !!(await navigator.serviceWorker.getRegistration())!.waiting,
      ),
    )
    .toBe(true);
  await page.getByRole("button", { name: en.stop, exact: true }).click();
  await expect(page.locator('meta[name="test-release"]')).toHaveAttribute(
    "content",
    "two",
    { timeout: 10000 },
  );
  await expect(page.locator(".settings-panel")).toBeVisible();
  await expect(page.locator("#duration")).toHaveValue("7");
  for (const [i, value] of [6.5, 1.5, 8, 0.5].entries())
    await expect(page.locator(`#phase-value-${i}`)).toHaveValue(String(value));
  await expect(page.locator(".settings-panel")).toHaveAttribute("data-home-state", "selected");
  await expect(page.locator(".settings-panel")).toHaveAttribute("data-selected-practice", "custom");
  const htmlKeys = await page.evaluate(async () =>
    (
      await Promise.all(
        (await caches.keys()).map(async (key) =>
          (await (await caches.open(key)).keys()).map((request) => request.url),
        ),
      )
    )
      .flat()
      .filter((url) => url.includes("index.html")),
  );
  expect(htmlKeys).toHaveLength(1);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("still-settings")!).volume,
    ),
  ).toBe(0.25);
  await page.reload();
  await expect(page.locator(".home-welcome")).toBeVisible();
  await page.locator('[data-home-choice="custom"]').click();
  await expect(page.locator("#duration")).toHaveValue("7");
  await expect(page.locator("#phase-value-0")).toHaveValue("6.5");
  await expect(page.locator(".settings-panel")).toHaveAttribute("data-selected-practice", "custom");
});

test("a second practicing tab blocks an idle tab update; closing it allows eventual activation", async ({
  page,
  context,
  site,
}) => {
  await open(page, site.url);
  await ready(page);
  const second = await context.newPage();
  await open(second, site.url);
  await second.getByRole("button", { name: en.start, exact: true }).click();
  await second.getByRole("button", { name: en.pause, exact: true }).click();
  site.release(2);
  await checkForUpdate(page);
  await page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistration())!.waiting!.postMessage({
      type: "BREATH_FLOW_ACTIVATE_IF_IDLE",
    }),
  );
  await page.waitForTimeout(300);
  await expect(page.locator('meta[name="test-release"]')).toHaveCount(0);
  await expect(second.locator(".session-panel")).toBeVisible();
  // The tabs intentionally have different schedules. The idle tab's update
  // must preserve its own configuration rather than the last localStorage writer.
  await configureBreathing(page, { preset: "boxBreathing", minutes: 7 });
  await showRetainedAdvanced(second);
  await second.getByRole("button", { name: en.advanced, exact: true }).click();
  await second
    .getByRole("slider", { name: en.volume, exact: true })
    .fill("0.3");
  await second.close();
  // Returning focus is one of the normal retry triggers (also online/60s).
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.locator('meta[name="test-release"]')).toHaveAttribute(
    "content",
    "two",
    { timeout: 10000 },
  );
  await expect(page.locator("#duration")).toHaveValue("7");
  await expect(page.locator(".settings-panel")).toHaveAttribute(
    "data-selected-practice",
    "box",
  );
});

test("a practice started during activation defers the reload until Stop", async ({
  page,
  site,
}) => {
  await open(page, site.url);
  await ready(page);
  await page.evaluate(() => {
    let started = false;
    // The manager has just replied idle. Start in this same task, before the
    // worker can act on that reply, to exercise the final controllerchange guard.
    navigator.serviceWorker.addEventListener("message", (event) => {
      if (event.data?.type === "BREATH_FLOW_CAN_UPDATE" && !started) {
        started = true;
        (document.querySelector(".start-button") as HTMLButtonElement).click();
      }
    });
  });
  site.release(2);
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())!.update();
  });
  await expect(page.locator(".session-panel")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const registration = (await navigator.serviceWorker.getRegistration())!;
        return (
          !!registration.active &&
          !registration.waiting &&
          !registration.installing
        );
      }),
    )
    .toBe(true);
  await expect(page.locator('meta[name="test-release"]')).toHaveCount(0);
  await page.getByRole("button", { name: en.stop, exact: true }).click();
  await expect(page.locator('meta[name="test-release"]')).toHaveAttribute(
    "content",
    "two",
    { timeout: 10000 },
  );
});

test("full-cycle completion releases a waiting update without interrupting the timer", async ({
  page,
  site,
}) => {
  await open(page, site.url);
  await ready(page);
  await page.clock.install({ time: new Date("2026-10-25T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-10-25T12:00:01Z"));
  await page.getByRole("button", { name: en.start, exact: true }).click();
  site.release(2);
  await checkForUpdate(page);
  await page.clock.runFor(3020);
  await expect(page.locator(".remaining-value")).toHaveText("01:06");
  await page.clock.fastForward(65000);
  await expect(page.locator(".remaining-value")).toHaveText("00:01");
  await expect(page.locator('meta[name="test-release"]')).toHaveCount(0);
  await page.clock.fastForward(1000);
  await expect(page.locator('meta[name="test-release"]')).toHaveAttribute(
    "content",
    "two",
    { timeout: 10000 },
  );
  await expect(page.locator(".settings-panel")).toBeVisible();
});

test('offline consented usage works without Google requests or replaying offline events', async ({ page, context, site }) => {
  await context.route('https://www.googletagmanager.com/**', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await context.route('https://*.google-analytics.com/**', route => route.abort());
  await open(page, site.url); await ready(page);
  await page.getByRole('button', { name: en.analyticsPreferences, exact: true }).click();
  await page.getByRole('button', { name: en.analyticsAllow, exact: true }).click();
  await context.setOffline(true);
  const google: string[] = []; page.on('request', r => { if (/googletagmanager|google-analytics/.test(r.url())) google.push(r.url()); });
  await page.reload(); await page.locator('[data-home-choice="coherent"]').click(); await expect(page.locator('.start-button')).toBeEnabled();
  expect(await page.evaluate(() => (window.dataLayer ?? []).filter(value => Array.from(value as ArrayLike<unknown>)[0] === 'event').length)).toBe(0);
  await page.getByRole('button', { name: en.start, exact: true }).click();
  await expect(page.locator('.breath-circle')).toHaveAttribute('data-phase', '0', { timeout: 7000 });
  await page.getByRole('button', { name: en.stop, exact: true }).click();
  expect(google).toEqual([]);
  await context.setOffline(false);
  await expect.poll(() => page.evaluate(() => (window.dataLayer ?? []).filter(value => {
    const command = Array.from(value as ArrayLike<unknown>); return command[0] === 'event' && command[1] === 'app_opened';
  }).length)).toBe(1);
  const names = await page.evaluate(() => (window.dataLayer ?? []).map(value => Array.from(value as ArrayLike<unknown>)).filter(cmd => cmd[0] === 'event').map(cmd => cmd[1]));
  expect(names).toEqual(['app_opened', 'page_view']);
});


test("offline production sessions use recorded high/middle/low/middle cues", async ({ page, context, site }) => {
  await page.addInitScript(observeSamples);
  await open(page, site.url, "bowls");
  await ready(page);
  await context.setOffline(true);
  await page.reload();
  await configureBreathing(page, { preset: "custom", rhythm: [1, 1, 1, 1], minutes: 1 });
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  await page.locator('.start-button').click();
  await page.clock.runFor(2990);
  expect(await page.evaluate(() => (window as any).sampleAudio.starts)).toEqual([]);
  await page.clock.runFor(30);
  for (let phase = 0; phase < 7; phase++) await page.clock.runFor(1000);
  const result = await page.evaluate(() => ({
    files: (window as any).sampleAudio.starts.map((event: any) => event.url.split('/').at(-1)),
    oscillators: (window as any).sampleAudio.oscillators,
  }));
  expect(result.files).toEqual(Array(2).fill(['high_F4_349Hz.mp3', 'mid_C4_262Hz.mp3', 'low_F3_174Hz.mp3', 'mid_C4_262Hz.mp3']).flat());
  expect(result.oscillators).toBe(0);
  await page.getByRole('button', { name: en.stop, exact: true }).click();
});
for (const target of ['choosing','selected','details'] as const) test(`safe update retains ${target} navigation and Back/Forward continuity`,async({page,site})=>{
  await open(page,site.url);await ready(page);
  if(target==='choosing') { await page.locator('.choose-another').click();await expect(page.locator('.home-welcome')).toBeVisible(); }
  if(target==='details') {
    await page.locator('.explore-choice').click();await page.locator('[data-practice="extended"]').click();
    await page.locator('#practice-base').fill('5.5');await page.locator('#duration').fill('5');await page.locator('#duration').blur();
  }
  site.release(2);
  // Idle updates activate immediately; unlike busy-practice tests, no waiting
  // worker is required here and evaluation must not span the ensuing reload.
  await page.evaluate(()=>{void navigator.serviceWorker.getRegistration().then(registration=>registration?.update());});
  await expect(page.locator('meta[name="test-release"]')).toHaveAttribute('content','two',{timeout:15000});
  if(target==='details') {
    await expect(page.locator('[data-practice-detail="extended"]')).toBeVisible();await expect(page.locator('#practice-base')).toHaveValue('5.5');
    await page.goBack();await expect(page.locator('.practice-list')).toBeVisible();await page.goBack();await expect(page.locator('.start-button')).toBeEnabled();
    await page.goForward();await page.goForward();await expect(page.locator('#practice-base')).toHaveValue('5.5');
  } else {
    await expect(page.locator('.settings-panel')).toHaveAttribute('data-home-state',target);
    if(target==='selected'){ await page.goBack();await expect(page.locator('.home-welcome')).toBeVisible();await page.goForward();await expect(page.locator('.start-button')).toBeEnabled(); }
  }
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('still-settings')!));expect(saved.navigation).toBeUndefined();
});
test('waiting update remains blocked while Back confirmation pauses the live practice',async({page,site})=>{
  await open(page,site.url);await ready(page);await page.locator('.start-button').click();
  site.release(2);await checkForUpdate(page);await page.goBack();
  await expect(page.getByRole('dialog',{name:en.leavePracticeTitle})).toBeVisible();
  await page.waitForTimeout(200);await expect(page.locator('meta[name="test-release"]')).toHaveCount(0);
  await page.getByRole('button',{name:en.stayInPractice,exact:true}).click();await page.waitForTimeout(200);
  await expect(page.locator('meta[name="test-release"]')).toHaveCount(0);
  await page.getByRole('button',{name:en.stop,exact:true}).click();
  await expect(page.locator('meta[name="test-release"]')).toHaveAttribute('content','two',{timeout:15000});
  await expect(page.locator('.start-button')).toBeEnabled();
});

for(const view of ['library','introduction'] as const)test(`Kids safe update preserves ${view}, both profiles and offline artwork`,async({page,context,site})=>{
  await open(page,site.url);await ready(page);
  const adult=await page.evaluate(()=>localStorage.getItem('still-settings'));
  await page.locator('.explore-choice').click();await page.getByRole('button',{name:en.categoryKids,exact:true}).click();
  await page.locator('[data-practice="flower-candle"]').click();await page.locator('.kids-practice-settings summary').click();
  await page.locator('#kids-inhale').focus();await page.keyboard.press('End');await page.locator('#duration').fill('2');
  if(view==='library')await page.locator('.discovery-back').click();
  site.release(2);await page.evaluate(()=>{void navigator.serviceWorker.getRegistration().then(r=>r?.update());});
  await expect(page.locator('meta[name="test-release"]')).toHaveAttribute('content','two',{timeout:15000});
  expect(await page.evaluate(()=>localStorage.getItem('still-settings'))).toBe(adult);
  if(view==='library') {await expect(page.getByRole('button',{name:en.categoryKids,exact:true})).toHaveAttribute('aria-pressed','true');await page.locator('[data-practice="flower-candle"]').click();}
  await expect(page.locator('.kids-details')).toBeVisible();await page.locator('.kids-practice-settings summary').click();
  await expect(page.locator('#kids-inhale')).toHaveValue('6');await expect(page.locator('#duration')).toHaveValue('2');
  await context.setOffline(true);await page.reload();await expect(page.locator('.kids-details')).toBeVisible();
  await page.locator('.kids-practice-settings summary').click();await expect(page.locator('#kids-inhale')).toHaveValue('6');
  await page.locator('.start-button').click();await expect(page.locator('.remaining-value')).toHaveText('02:06');
  await page.locator('.kids-illustration img').first().waitFor({state:'attached'});
  const images=await page.locator('.kids-illustration img').evaluateAll(async nodes=>{await Promise.all(nodes.map(n=>(n as HTMLImageElement).decode()));return nodes.every(n=>(n as HTMLImageElement).naturalWidth>0);});expect(images).toBe(true);
  await page.getByRole('button',{name:en.stop,exact:true}).click();await expect(page.locator('.kids-details')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('still-settings'))).toBe(adult);
});

test('Hebrew introduction recording plays offline and a waiting update cannot interrupt narration',async({page,context,site})=>{
 test.setTimeout(90000);
 await page.addInitScript(()=>{
  localStorage.setItem('breath-flow-language','he');localStorage.setItem('breath-flow-analytics-consent','denied');localStorage.setItem('still-settings',JSON.stringify({sound:'silent'}));
  const w=window as any,NativeAudio=window.Audio;w.voiceAudios=[];
  w.Audio=function(src:string){const a=new NativeAudio(src);a.addEventListener('ended',()=>w.voiceEnded={time:a.currentTime,duration:a.duration});w.voiceAudios.push(a);return a;};w.Audio.prototype=NativeAudio.prototype;
 });
 await page.goto(site.url);await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.locator('.explore-choice').click();await page.getByRole('button',{name:'ילדים',exact:true}).click();await page.locator('[data-practice="flower-candle"]').click();
 await context.setOffline(true);await page.reload();await expect(page.locator('.kids-details')).toBeVisible();
 await page.locator('.start-button').click();await expect.poll(()=>page.evaluate(()=>(window as any).voiceAudios.at(-1)?.currentTime??0)).toBeGreaterThan(.1);
 // A streaming MP3 may report Infinity until its final frame; playback uses ended, not duration.
 await page.getByRole('button',{name:'השהיה',exact:true}).click();
 await context.setOffline(false);site.release(2);await checkForUpdate(page);
 await page.waitForTimeout(300);expect(await page.locator('meta[name="test-release"]').count()).toBe(0);await expect(page.getByText('ההקדמה מושהית',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'המשך',exact:true}).click();await expect(page.locator('.phase-count')).toHaveText('3',{timeout:30000});
 const ended=await page.evaluate(()=>(window as any).voiceEnded);expect(ended.time).toBeGreaterThan(25);expect(ended.time).toBeLessThan(26);
 await page.waitForTimeout(300);expect(await page.locator('meta[name="test-release"]').count()).toBe(0);
 await page.getByRole('button',{name:'סיום',exact:true}).click();await expect(page.locator('meta[name="test-release"]')).toHaveCount(1);await expect(page.locator('.kids-details')).toBeVisible();
 await expect(page.getByRole('button',{name:'השמעת ההקדמה שוב',exact:true})).toBeVisible();
});

for(const view of ['introduction','library']as const)test(`Bee safe update preserves ${view}, independent profiles and offline flight`,async({page,context,site})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('breath-flow-language','en');localStorage.setItem('breath-flow-analytics-consent','denied');localStorage.setItem('breath-flow-bee-introduction',JSON.stringify({version:1,he:{enabled:false}}));
 });
 await page.goto(site.url);await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.locator('.explore-choice').click();await page.getByRole('button',{name:en.categoryKids,exact:true}).click();await page.locator('[data-practice="bee-breathing"]').click();await page.locator('.kids-practice-settings summary').click();
 await page.locator('#bee-phase-0').focus();await page.keyboard.press('End');await page.locator('#bee-phase-2').focus();await page.keyboard.press('End');await page.locator('#duration').fill('2');
 const original=await page.evaluate(()=>({adult:localStorage.getItem('still-settings'),flower:localStorage.getItem('breath-flow-kids-settings')}));
 if(view==='library')await page.locator('.discovery-back').click();
 site.release(2);await page.evaluate(async()=>{await(await navigator.serviceWorker.getRegistration())!.update();});await expect(page.locator('meta[name="test-release"]')).toHaveCount(1);
 if(view==='library'){await expect(page.getByRole('button',{name:en.categoryKids,exact:true})).toHaveAttribute('aria-pressed','true');await page.locator('[data-practice="bee-breathing"]').click();}
 await page.locator('.kids-practice-settings summary').click();await expect(page.locator('#bee-phase-0')).toHaveValue('6');await expect(page.locator('#bee-phase-2')).toHaveValue('12');await expect(page.locator('#duration')).toHaveValue('2');
 await context.setOffline(true);await page.reload();await expect(page.locator('.bee-details')).toBeVisible();
 const decoded=await page.locator('.bee-artwork image').first().evaluate(async n=>{const image=new Image();image.src=(n as SVGImageElement).href.baseVal;await image.decode();return image.naturalWidth;});expect(decoded).toBe(1254);
 await page.clock.install();await page.locator('.start-button').click();await expect(page.locator('.remaining-value')).toHaveText('02:06');await page.clock.runFor(10000);await expect(page.locator('.bee-flight-guide')).toBeVisible();
 await page.getByRole('button',{name:en.stop,exact:true}).click();await expect(page.locator('.bee-details')).toBeVisible();
 expect(await page.evaluate(()=>({adult:localStorage.getItem('still-settings'),flower:localStorage.getItem('breath-flow-kids-settings')}))).toEqual(original);
});

test('Bee Hebrew recording plays fully offline and its acknowledgment stays independent',async({page,context,site})=>{
 test.setTimeout(60000);
 await page.addInitScript(()=>{
  localStorage.setItem('breath-flow-language','he');localStorage.setItem('breath-flow-analytics-consent','denied');localStorage.setItem('still-settings',JSON.stringify({sound:'silent'}));
  localStorage.setItem('breath-flow-flower-candle-introduction',JSON.stringify({version:1,he:{enabled:false,acknowledged:true}}));
 });
 await page.goto(site.url);await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);await page.reload();
 await page.locator('.explore-choice').click();await page.getByRole('button',{name:'ילדים',exact:true}).click();
 await page.locator('[data-practice="bee-breathing"]').click();await page.locator('.start-button').click();
 await expect(page.getByText('מקשיבים להקדמה',{exact:true})).toBeVisible();await expect(page.locator('.phase-count')).toHaveText('3',{timeout:40000});await expect(page.locator('.remaining-value')).toHaveText('01:04');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('breath-flow-bee-introduction')!).he.acknowledged)).toBe(true);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('breath-flow-flower-candle-introduction')!).he.enabled)).toBe(false);
});
